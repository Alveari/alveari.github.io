import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createGateway, verifyBundle } from "../genesis/profile.mjs";
import { eraseAuthorityForHive } from "../genesis/workshop.mjs";
import { issueAuthorityEnvelope, verifyAuthorityEnvelope, verifyAuthorityChain, simulateRevocation } from "../genesis/authority.mjs";
import {
    createContextDisclosure, createApprovalGate, createReproducibilityReceipt,
    validateApprovalGate, validateContextDisclosure, validateDiscoveryPair, validateReproducibilityReceipt
} from "../genesis/interop.mjs";

const readJson = path => readFile(new URL(path, import.meta.url), "utf8").then(JSON.parse);
const manifestSchema = await readJson("../genesis/gateway-manifest.schema.json");
const authoritySchema = await readJson("../genesis/authority.schema.json");
const nowText = "2026-12-26T00:00:00.000Z";
const now = Date.parse(nowText);
const expiresAt = "2026-12-26T00:15:00.000Z";

async function hive(name, parent) { return createGateway(name, manifestSchema, parent); }

test("authority envelope binds purpose, audience, subject, scope, expiry and SHA-256 commitment", async () => {
    const root = await hive("Root");
    const child = await hive("Child", root);
    const envelope = await issueAuthorityEnvelope({
        issuer: root, subjectId: child.bundle.chain.at(-1).manifest.id,
        purpose: "Inspect synthetic status", resources: ["synthetic://status"], actions: ["read"],
        issuedAt: nowText, notBefore: nowText, expiresAt, schema: manifestSchema, now
    });
    assert.equal(envelope.profile, "alv-authority-workshop-v0.1");
    assert.match(envelope.commitment, /^urn:sha256:[0-9a-f]{64}$/);
    assert.equal(envelope.signature.method, "portal-p256-spki-sha256-v1");
    assert.equal((await verifyAuthorityEnvelope(envelope, root, { schema: manifestSchema, now })).claims.purpose, "Inspect synthetic status");
    assert.equal(authoritySchema.properties.claims.properties.parentGrantCommitment.oneOf.length, 2);

    const tampered = structuredClone(envelope);
    tampered.claims.purpose = "Different purpose";
    await assert.rejects(verifyAuthorityEnvelope(tampered, root, { schema: manifestSchema, now }), /commitment mismatch/);
    const badSignature = structuredClone(envelope);
    badSignature.signature.value = child.bundle.chain.at(-1).signature;
    await assert.rejects(verifyAuthorityEnvelope(badSignature, root, { schema: manifestSchema, now }), /signature/);
});

test("delegation preserves purpose and audience, narrows scope and expiry, and consumes depth", async () => {
    const root = await hive("Root");
    const child = await hive("Child", root);
    const leaf = await hive("Leaf", child);
    const base = await issueAuthorityEnvelope({
        issuer: root, subjectId: child.bundle.chain.at(-1).manifest.id,
        purpose: "Review synthetic records", audience: "local-workshop",
        resources: ["synthetic://records", "synthetic://status"], actions: ["read", "summarize"],
        issuedAt: nowText, notBefore: nowText, expiresAt, delegationAllowed: true, delegationDepth: 1,
        schema: manifestSchema, now
    });
    const delegated = await issueAuthorityEnvelope({
        issuer: child, subjectId: leaf.bundle.chain.at(-1).manifest.id,
        purpose: "Review synthetic records", audience: "local-workshop",
        resources: ["synthetic://status"], actions: ["read"],
        issuedAt: nowText, notBefore: nowText, expiresAt: "2026-12-26T00:10:00.000Z",
        parentEnvelope: { envelope: base, subjectHive: child }, parentIssuer: root,
        schema: manifestSchema, now
    });
    assert.equal(delegated.claims.parentGrantCommitment, base.commitment);
    assert.deepEqual(delegated.claims.scope.actions, ["read"]);
    await verifyAuthorityEnvelope(delegated, child, { schema: manifestSchema, now });
    const parentLookup = commitment => commitment === base.commitment ? { envelope: base, issuer: root } : null;
    await verifyAuthorityChain(delegated, child, { schema: manifestSchema, now, resolveParent: parentLookup });
    await assert.rejects(verifyAuthorityChain(delegated, child, { schema: manifestSchema, now }), /requires its parent envelope/);
    await assert.rejects(verifyAuthorityChain(delegated, child, {
        schema: manifestSchema, now, resolveParent: parentLookup, revoked: new Set([base.commitment])
    }), /locally revoked/);

    const attempt = overrides => issueAuthorityEnvelope({
        issuer: child, subjectId: leaf.bundle.chain.at(-1).manifest.id,
        purpose: "Review synthetic records", audience: "local-workshop",
        resources: ["synthetic://status"], actions: ["read"],
        issuedAt: nowText, notBefore: nowText, expiresAt: "2026-12-26T00:10:00.000Z",
        parentEnvelope: { envelope: base, subjectHive: child }, parentIssuer: root,
        schema: manifestSchema, now, ...overrides
    });
    await assert.rejects(attempt({ actions: ["read", "write"] }), /exceeds its parent/);
    await assert.rejects(attempt({ purpose: "Another purpose" }), /preserve the parent purpose/);
    await assert.rejects(attempt({ expiresAt: "2026-12-26T00:16:00.000Z" }), /outlive/);
    await assert.rejects(attempt({ delegationAllowed: true, delegationDepth: 1 }), /remaining delegation depth/);
});

test("expiry and simulated local revocation fail closed without changing Genesis lineage", async () => {
    const root = await hive("Root");
    const child = await hive("Child", root);
    const envelope = await issueAuthorityEnvelope({
        issuer: root, subjectId: child.bundle.chain.at(-1).manifest.id,
        purpose: "Synthetic check", resources: ["synthetic://status"], actions: ["read"],
        issuedAt: nowText, notBefore: nowText, expiresAt, schema: manifestSchema, now
    });
    await assert.rejects(verifyAuthorityEnvelope(envelope, root, { schema: manifestSchema, now: Date.parse(expiresAt) }), /expired/);
    const record = simulateRevocation(envelope, nowText);
    await assert.rejects(verifyAuthorityEnvelope(envelope, root, { schema: manifestSchema, now, revoked: new Set([record.commitment]) }), /locally revoked/);
    const verifiedChild = await verifyBundle(child.bundle, manifestSchema);
    assert.equal(verifiedChild.record.manifest.id, child.bundle.chain.at(-1).manifest.id);
});

test("unknown fields, duplicate scope values and signature-profile substitutions reject", async () => {
    const root = await hive("Root");
    const child = await hive("Child", root);
    const args = {
        issuer: root, subjectId: child.bundle.chain.at(-1).manifest.id, purpose: "Synthetic check",
        resources: ["synthetic://status"], actions: ["read"], issuedAt: nowText, notBefore: nowText,
        expiresAt, schema: manifestSchema, now
    };
    await assert.rejects(issueAuthorityEnvelope({ ...args, actions: ["read", "read"] }), /duplicate/);
    const valid = await issueAuthorityEnvelope(args);
    await assert.rejects(verifyAuthorityEnvelope({ ...valid, unrecognized: true }, root, { schema: manifestSchema, now }), /Malformed authority/);
    const format = structuredClone(valid);
    format.signature.method = "ed25519-pcp-v0";
    await assert.rejects(verifyAuthorityEnvelope(format, root, { schema: manifestSchema, now }), /Unsupported authority signature/);
});

test("context disclosure, approval and reproducibility receipt shells are deterministic and data-only", async () => {
    const disclosureArgs = {
        purpose: "Review fixture", audience: "local-test", now: nowText,
        items: [{ value: "synthetic record", classification: "synthetic-private", disclosed: true }]
    };
    const disclosure = await createContextDisclosure(disclosureArgs);
    assert.deepEqual(await createContextDisclosure(disclosureArgs), disclosure);
    assert.equal(validateContextDisclosure(disclosure), true);
    assert.ok(!JSON.stringify(disclosure).includes("synthetic record"));
    const approval = await createApprovalGate({ request: disclosure, recordedAt: nowText });
    assert.equal(approval.state, "pending");
    assert.equal(validateApprovalGate(approval), true);
    const receiptArgs = {
        contractVersion: "alv-interop-001/0.1", fixtureSet: "synthetic-v1", input: disclosure,
        result: "valid", adapterIdentity: "offline-reference/0.1", recordedAt: nowText
    };
    const receipt = await createReproducibilityReceipt(receiptArgs);
    assert.deepEqual(await createReproducibilityReceipt(receiptArgs), receipt);
    assert.equal(validateReproducibilityReceipt(receipt), true);
    assert.throws(() => validateApprovalGate({ ...approval, approverClass: "agent" }), /Invalid approval/);
});

test("AAA discovery advertises none and contains no callable endpoints", async () => {
    const agents = await readJson("../.well-known/agents.json");
    const instructions = await readJson("../.well-known/ai-instructions.json");
    assert.equal(validateDiscoveryPair(agents, instructions), true);
    assert.equal(agents.agent_card.endpoints.action_root, "none");
    assert.deepEqual(agents.endpoints, []);
    assert.equal(instructions.policy.allow_autonomous_execution, false);
});

test("offline conformance manifest is complete and does not claim production actions", async () => {
    const manifest = await readJson("../genesis/interop/conformance.json");
    const testNames = new Set([
        "authority envelope binds purpose, audience, subject, scope, expiry and SHA-256 commitment",
        "delegation preserves purpose and audience, narrows scope and expiry, and consumes depth",
        "expiry and simulated local revocation fail closed without changing Genesis lineage",
        "unknown fields, duplicate scope values and signature-profile substitutions reject",
        "context disclosure, approval and reproducibility receipt shells are deterministic and data-only",
        "AAA discovery advertises none and contains no callable endpoints",
        "erasing a Hive removes its authority records, revocations and descendant grant dependencies only"
    ]);
    assert.equal(manifest.deterministic, true);
    assert.equal(manifest.network_required, false);
    assert.equal(manifest.production_actions, false);
    assert.equal(manifest.cases.length, testNames.size);
    assert.ok(manifest.cases.every(item => testNames.has(item.test)));
});

test("erasing a Hive removes its authority records, revocations and descendant grant dependencies only", () => {
    const root = "urn:sha256:" + "1".repeat(64);
    const child = "urn:sha256:" + "2".repeat(64);
    const leaf = "urn:sha256:" + "3".repeat(64);
    const peer = "urn:sha256:" + "4".repeat(64);
    const otherIssuer = "urn:sha256:" + "5".repeat(64);
    const records = new Map([
        ["base", { issuerId: root, subjectId: child, parentCommitment: null }],
        ["delegated", { issuerId: child, subjectId: leaf, parentCommitment: "base" }],
        ["unrelated", { issuerId: otherIssuer, subjectId: peer, parentCommitment: null }]
    ]);
    const revocations = new Set(["base", "delegated", "unrelated"]);
    assert.equal(eraseAuthorityForHive(records, revocations, root), 2);
    assert.deepEqual([...records.keys()], ["unrelated"]);
    assert.deepEqual([...revocations], ["unrelated"]);
});
