import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { createGateway } from "../genesis/profile.mjs";
import { trustRootLocally, issueAdvancedSettings } from "../genesis/settings.mjs";
import { AuthorityEvaluationEngine, evaluateProposedAction, verifyDecisionReceipt, proposalProfile } from "../genesis/authority-engine.mjs";
import { createGenome } from "../genesis/genome.mjs";

const schema = JSON.parse(await readFile(new URL("../genesis/gateway-manifest.schema.json", import.meta.url)));
const fixed = "2026-12-28T00:00:00.000Z";
const now = Date.parse(fixed);
const makeHive = (name, parent) => createGateway(name, schema, parent);

async function setup({ approvalRequired = true, budget = { invocations: 2, contextBytes: 4, receiptRecords: 2 } } = {}) {
    const rootHive = await makeHive("Evaluator root");
    const subjectHive = await makeHive("Proposed actor", rootHive);
    const trustedRoot = await trustRootLocally(rootHive, schema, { humanConfirmed: true, acceptedAt: fixed });
    const settings = await issueAdvancedSettings({
        issuer: rootHive, subjectHive, subjectId: subjectHive.bundle.chain.at(-1).manifest.id,
        trustedRoot, purpose: "Inspect synthetic status", audience: "offline-engine-test",
        scope: { resources: ["synthetic://status"], actions: ["read-status"] },
        budget, context: { public: true, syntheticPrivate: true, secret: false },
        delegationDepth: 0, approvalRequired, issuedAt: fixed, expiresAt: "2026-12-28T01:00:00.000Z", schema, now
    });
    return { rootHive, subjectHive, trustedRoot, authority: { settings, issuerHive: rootHive, subjectHive }, schema };
}

const proposalFor = (subject, contexts = []) => ({
    profile: proposalProfile, id: "status-check-1", actorGateway: subject.bundle.chain.at(-1).manifest.id,
    action: "read-status", resource: "synthetic://status", purpose: "Inspect synthetic status",
    audience: "offline-engine-test", contexts
});

test("authority engine denies missing identity, scope, and approval by default and signs denial receipts", async () => {
    const f = await setup();
    const proposal = proposalFor(f.subjectHive);
    const approval = { profile: "synthetic-human-approval-v0.1", id: "approval-1" };
    const denied = await evaluateProposedAction({ ...f, proposal, now });
    assert.equal(denied.decision, "deny");
    assert.equal(denied.reason, "approval-required");
    assert.deepEqual(await verifyDecisionReceipt(denied.receipt, f.rootHive, f.trustedRoot, schema), {
        valid: true, decision: "deny", reason: "approval-required"
    });

    const wrongActor = { ...proposal, actorGateway: "urn:sha256:" + "f".repeat(64) };
    const actorDenied = await evaluateProposedAction({ ...f, proposal: wrongActor, now,
        approval, verifyApproval: async () => true });
    assert.equal(actorDenied.reason, "actor-identity-mismatch");
    const scopeDenied = await evaluateProposedAction({ ...f, proposal: { ...proposal, action: "write-status" }, now,
        approval, verifyApproval: async () => true });
    assert.equal(scopeDenied.reason, "scope-denied");
});

test("authority evaluator requires an explicitly human-confirmed, time-valid trust anchor", async () => {
    const f = await setup({ approvalRequired: false });
    const forged = { ...f.trustedRoot, confirmation: "caller-asserted" };
    await assert.rejects(evaluateProposedAction({ ...f, trustedRoot: forged,
        proposal: proposalFor(f.subjectHive), now }), /trusted root signing key is required/);
    await assert.rejects(evaluateProposedAction({ ...f, proposal: proposalFor(f.subjectHive), now: now - 1 }),
        /trusted root signing key is required/);
});

test("authority engine checks context integrity and budget before allowing, then emits verifiable receipts", async () => {
    const f = await setup();
    const usage = new Map();
    const context = { commitment: "urn:sha256:" + "a".repeat(64), classification: "synthetic-private", byteLength: 3 };
    const proposal = proposalFor(f.subjectHive, [context]);
    const approved = { profile: "synthetic-human-approval-v0.1", id: "approval-1" };
    const evaluate = options => evaluateProposedAction({ ...f, proposal, usage, now, approval: approved,
        verifyApproval: async (value, action) => value?.id === "approval-1" && action.id === proposal.id,
        verifyContext: async record => record.commitment === context.commitment, ...options });
    const allow = await evaluate();
    assert.equal(allow.decision, "allow");
    assert.equal(usage.get(f.authority.settings.commitment).contextBytes, 3);
    assert.equal((await verifyDecisionReceipt(allow.receipt, f.rootHive, f.trustedRoot, schema)).valid, true);

    const tooMuch = { ...context, commitment: "urn:sha256:" + "b".repeat(64), byteLength: 2 };
    const overBudget = await evaluate({ proposal: proposalFor(f.subjectHive, [tooMuch]),
        verifyContext: async () => true });
    assert.equal(overBudget.decision, "deny");
    assert.equal(overBudget.reason, "budget-exhausted");
    assert.equal(usage.get(f.authority.settings.commitment).invocations, 1);

    const unverified = await evaluate({ proposal: proposalFor(f.subjectHive, [tooMuch]), verifyContext: undefined });
    assert.equal(unverified.reason, "context-integrity-unverified");
    const secret = await evaluate({ proposal: proposalFor(f.subjectHive, [{ ...tooMuch, classification: "secret" }]) });
    assert.equal(secret.reason, "secret-context-denied");

    const tampered = structuredClone(allow.receipt);
    tampered.claims.decision = "deny";
    await assert.rejects(verifyDecisionReceipt(tampered, f.rootHive, f.trustedRoot, schema), /commitment mismatch/);
    const malformed = structuredClone(allow.receipt);
    delete malformed.claims.approvalStatus;
    await assert.rejects(verifyDecisionReceipt(malformed, f.rootHive, f.trustedRoot, schema), /Malformed decision receipt claims/);
});

test("revoked and expired authority cannot reach the proposed execution boundary", async () => {
    const f = await setup({ approvalRequired: false });
    const proposal = proposalFor(f.subjectHive);
    const revoked = new Set([f.authority.settings.commitment]);
    const denied = await evaluateProposedAction({ ...f, proposal, now, revoked });
    assert.equal(denied.decision, "deny");
    assert.equal(denied.reason, "authority-revoked");
    const expired = await evaluateProposedAction({ ...f, proposal,
        now: Date.parse("2026-12-28T01:00:00.000Z") });
    assert.equal(expired.reason, "authority-expired");
});

test("stateful engine retains bounded usage and propagates simulated parent revocation", async () => {
    const f = await setup({ approvalRequired: false, budget: { invocations: 2, contextBytes: 32, receiptRecords: 2 } });
    const engine = new AuthorityEvaluationEngine({ schema, trustedRoot: f.trustedRoot, rootHive: f.rootHive, now: () => now });
    const proposal = proposalFor(f.subjectHive);
    assert.equal((await engine.evaluate(proposal, f.authority)).decision, "allow");
    assert.equal((await engine.evaluate({ ...proposal, id: "status-check-2" }, f.authority)).decision, "allow");
    const exhausted = await engine.evaluate({ ...proposal, id: "status-check-3" }, f.authority);
    assert.equal(exhausted.reason, "budget-exhausted");
    assert.equal(engine.usageFor(f.authority.settings.commitment).invocations, 2);
    engine.revoke(f.authority.settings.commitment);
    assert.equal((await engine.evaluate({ ...proposal, id: "status-check-4" }, f.authority)).reason, "authority-revoked");
});

test("authority engine applies signed inherited Genome ceilings before issuing an allow receipt", async () => {
    const f = await setup();
    const rootId = f.rootHive.bundle.chain.at(-1).manifest.id;
    const genome = await createGenome({ genomeId: "synthetic-authority-charter", signers: [{ bundle: f.rootHive.bundle, key: f.rootHive.key }], schema,
        policies: [{ id: "action-ceiling", scope: "authority-ceiling",
            constraints: { allowedActions: ["read-status"], maxDelegationDepth: 0, approvalRequired: true },
            consent: { mode: "founder", threshold: 1, eligiblePrincipals: [rootId] },
            provenance: { source: "urn:synthetic:authority-test", version: "1", effectiveAt: fixed } }] });
    const authority = { ...f.authority, genome: { genomes: [genome], signerBundles: [{ bundle: f.rootHive.bundle }] } };
    const approved = { profile: "synthetic-human-approval-v0.1", id: "genome-test-approval" };
    const allowed = await evaluateProposedAction({ ...f, authority, proposal: proposalFor(f.subjectHive), now, approval: approved, verifyApproval: async () => true });
    assert.equal(allowed.decision, "allow");
    const tampered = structuredClone(genome);
    tampered.policies[0].constraints.allowedActions = ["read-status", "write-status"];
    const invalid = await evaluateProposedAction({ ...f, authority: { ...authority, genome: { ...authority.genome, genomes: [tampered] } }, proposal: proposalFor(f.subjectHive), now, approval: approved, verifyApproval: async () => true });
    assert.equal(invalid.decision, "deny");
    assert.match(invalid.reason, /invalid|integrity/);
});

test("delegated sibling grants share and cannot exceed an inherited ancestor budget", async () => {
    const rootHive = await makeHive("Budget root");
    const childHive = await makeHive("Budget delegate", rootHive);
    const leafA = await makeHive("Budget leaf A", childHive);
    const leafB = await makeHive("Budget leaf B", childHive);
    const trustedRoot = await trustRootLocally(rootHive, schema, { humanConfirmed: true, acceptedAt: fixed });
    const rootSettings = await issueAdvancedSettings({
        issuer: rootHive, subjectHive: childHive, subjectId: childHive.bundle.chain.at(-1).manifest.id,
        trustedRoot, purpose: "Inspect synthetic status", audience: "offline-engine-test",
        scope: { resources: ["synthetic://status"], actions: ["read-status"] },
        budget: { invocations: 1, contextBytes: 8, receiptRecords: 1 },
        context: { public: true, syntheticPrivate: true, secret: false }, delegationDepth: 1,
        approvalRequired: false, issuedAt: fixed, expiresAt: "2026-12-28T01:00:00.000Z", schema, now
    });
    const rootRecord = { settings: rootSettings, issuer: rootHive, subjectHive: childHive };
    const resolveParent = async commitment => commitment === rootSettings.commitment ? rootRecord : null;
    const childGrant = async leaf => issueAdvancedSettings({
        issuer: childHive, subjectHive: leaf, subjectId: leaf.bundle.chain.at(-1).manifest.id,
        trustedRoot, purpose: "Inspect synthetic status", audience: "offline-engine-test",
        scope: { resources: ["synthetic://status"], actions: ["read-status"] },
        budget: { invocations: 1, contextBytes: 8, receiptRecords: 1 },
        context: { public: true, syntheticPrivate: true, secret: false }, delegationDepth: 0,
        approvalRequired: false, issuedAt: fixed, expiresAt: "2026-12-28T01:00:00.000Z", schema, now,
        parent: { settings: rootSettings, subjectHive: childHive }, parentIssuer: rootHive
    });
    const [settingsA, settingsB] = await Promise.all([childGrant(leafA), childGrant(leafB)]);
    const engine = new AuthorityEvaluationEngine({ schema, trustedRoot, rootHive, now: () => now });
    const authority = (settings, subjectHive) => ({ settings, issuerHive: childHive, subjectHive, resolveParent });
    const first = await engine.evaluate(proposalFor(leafA), authority(settingsA, leafA));
    assert.equal(first.decision, "allow");
    const second = await engine.evaluate(proposalFor(leafB), authority(settingsB, leafB));
    assert.equal(second.decision, "deny");
    assert.equal(second.reason, "budget-exhausted");
    assert.equal(engine.usageFor(rootSettings.commitment).invocations, 1);
    assert.equal(second.receipt.claims.budget.authorityChain.length, 1);
    assert.equal(second.receipt.claims.budget.authorityChain[0].authorityCommitment, rootSettings.commitment);
});

test("offline CLI verifies public decision receipts without a private key", async () => {
    const f = await setup({ approvalRequired: false });
    const result = await evaluateProposedAction({ ...f, proposal: proposalFor(f.subjectHive), now });
    const directory = await mkdtemp(join(tmpdir(), "alv-authority-cli-"));
    try {
        const paths = {
            schema: join(directory, "manifest.schema.json"), root: join(directory, "root.package.json"),
            anchor: join(directory, "trust-anchor.json"), receipt: join(directory, "receipt.json")
        };
        await Promise.all([
            writeFile(paths.schema, JSON.stringify(schema)),
            writeFile(paths.root, JSON.stringify(f.rootHive.bundle)),
            writeFile(paths.anchor, JSON.stringify(f.trustedRoot)),
            writeFile(paths.receipt, JSON.stringify(result.receipt))
        ]);
        const child = spawnSync(process.execPath, ["bin/alv-authority.mjs", "verify-receipt",
            "--schema", paths.schema, "--root-package", paths.root, "--trust-anchor", paths.anchor, "--receipt", paths.receipt],
        { encoding: "utf8" });
        assert.equal(child.status, 0, child.stderr);
        assert.deepEqual(JSON.parse(child.stdout), { valid: true, decision: "allow", reason: "all-local-checks-passed", commitment: result.receipt.commitment });
    } finally { await rm(directory, { recursive: true, force: true }); }
});
