import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createGateway, verifyBundle } from "../genesis/profile.mjs";
import { trustRootLocally, issueAdvancedSettings, verifyAdvancedSettingsChain, eraseAdvancedSettingsForHive } from "../genesis/settings.mjs";
import { proposeQueenBeePlan, validateQueenBeePlan, createQueenBeeFamily } from "../genesis/queen-bee.mjs";

const schema = JSON.parse(await readFile(new URL("../genesis/gateway-manifest.schema.json", import.meta.url)));
const fixed = "2026-12-26T00:00:00.000Z";
const expiry = "2026-12-26T01:00:00.000Z";
const now = Date.parse(fixed);
const freshHive = (name, parent) => createGateway(name, schema, parent);

test("Advanced Settings require explicit local root trust and bind independent identities", async () => {
    const root = await freshHive("Root");
    const child = await freshHive("Child", root);
    await assert.rejects(trustRootLocally(root, schema, { humanConfirmed: false, acceptedAt: fixed }), /human must explicitly confirm/);
    const anchor = await trustRootLocally(root, schema, { humanConfirmed: true, acceptedAt: fixed });
    const settings = await issueAdvancedSettings({
        issuer: root, subjectHive: child, subjectId: child.bundle.chain.at(-1).manifest.id, trustedRoot: anchor,
        purpose: "Local synthetic review", scope: { resources: ["synthetic://status"], actions: ["review"] },
        budget: { invocations: 10, contextBytes: 2048, receiptRecords: 10 },
        context: { public: true, syntheticPrivate: true, secret: false },
        delegationDepth: 3, approvalRequired: true, issuedAt: fixed, expiresAt: expiry, schema, now
    });
    assert.equal(settings.claims.issuerGateway, root.bundle.chain.at(-1).manifest.id);
    assert.equal(settings.claims.subjectGateway, child.bundle.chain.at(-1).manifest.id);
    assert.notEqual(settings.claims.issuerGateway, settings.claims.subjectGateway);
    await verifyAdvancedSettingsChain(settings, root, { schema, trustedRoot: anchor, subjectHive: child, now });
    const malformedSubject = structuredClone(child);
    malformedSubject.bundle.chain.at(-1).manifest.displayName = "Tampered";
    await assert.rejects(issueAdvancedSettings({
        issuer: root, subjectHive: malformedSubject, subjectId: child.bundle.chain.at(-1).manifest.id,
        trustedRoot: anchor, purpose: "Local synthetic review", scope: { resources: ["synthetic://status"], actions: ["review"] },
        issuedAt: fixed, expiresAt: expiry, schema, now
    }), /digest/);
    const otherRoot = await freshHive("Other root");
    const otherAnchor = await trustRootLocally(otherRoot, schema, { humanConfirmed: true, acceptedAt: fixed });
    await assert.rejects(verifyAdvancedSettingsChain(settings, root, { schema, trustedRoot: otherAnchor, subjectHive: child, now }), /trust root/);
    const substitutedAnchor = { ...anchor, manifestDigest: "urn:sha256:" + "0".repeat(64) };
    await assert.rejects(verifyAdvancedSettingsChain(settings, root, { schema, trustedRoot: substitutedAnchor, subjectHive: child, now }), /package does not match/);
});

test("local Hive erasure removes settings, dependent descendants and revocations while preserving unrelated records", () => {
    const root = "root", child = "child", grandchild = "grandchild", unrelated = "other";
    const records = new Map([
        ["root-grant", { issuerId: root, subjectId: child, rootId: root, parentCommitment: null }],
        ["child-grant", { issuerId: child, subjectId: grandchild, rootId: root, parentCommitment: "root-grant" }],
        ["other-grant", { issuerId: unrelated, subjectId: "elsewhere", rootId: unrelated, parentCommitment: null }]
    ]);
    const revoked = new Set(["root-grant", "child-grant", "other-grant"]);
    const roots = new Map([[root, {}], [unrelated, {}]]);
    assert.equal(eraseAdvancedSettingsForHive(records, revoked, roots, child), 2);
    assert.deepEqual([...records.keys()], ["other-grant"]);
    assert.deepEqual([...revoked], ["other-grant"]);
    assert.deepEqual([...roots.keys()], [root, unrelated]);
});

test("recursive Settings delegation attenuates scope, budgets, context, expiry and approval across generations", async () => {
    const root = await freshHive("Root");
    const child = await freshHive("Child", root);
    const grandchild = await freshHive("Grandchild", child);
    const greatGrandchild = await freshHive("Great grandchild", grandchild);
    const anchor = await trustRootLocally(root, schema, { humanConfirmed: true, acceptedAt: fixed });
    const common = {
        purpose: "Bounded synthetic cooperation", audience: "local workshop",
        scope: { resources: ["synthetic://status", "synthetic://context"], actions: ["read", "summarize"] },
        budget: { invocations: 9, contextBytes: 4096, receiptRecords: 9 },
        context: { public: true, syntheticPrivate: true, secret: false }, approvalRequired: true,
        issuedAt: fixed, expiresAt: expiry, schema, now
    };
    const first = await issueAdvancedSettings({ ...common, issuer: root, subjectHive: child, subjectId: child.bundle.chain.at(-1).manifest.id,
        trustedRoot: anchor, delegationDepth: 3 });
    const second = await issueAdvancedSettings({ ...common, issuer: child, subjectHive: grandchild, subjectId: grandchild.bundle.chain.at(-1).manifest.id,
        trustedRoot: anchor, delegationDepth: 2, scope: { resources: ["synthetic://status"], actions: ["read"] },
        budget: { invocations: 6, contextBytes: 2048, receiptRecords: 5 }, context: { public: true, syntheticPrivate: false, secret: false },
        expiresAt: "2026-12-26T00:50:00.000Z", parent: { settings: first, subjectHive: child }, parentIssuer: root });
    const third = await issueAdvancedSettings({ ...common, issuer: grandchild, subjectHive: greatGrandchild, subjectId: greatGrandchild.bundle.chain.at(-1).manifest.id,
        trustedRoot: anchor, delegationDepth: 1, scope: second.claims.scope,
        budget: { invocations: 3, contextBytes: 1024, receiptRecords: 3 }, context: second.claims.context,
        expiresAt: "2026-12-26T00:30:00.000Z",
        parent: { settings: second, subjectHive: grandchild, resolveParent: commitment => commitment === first.commitment ? { settings: first, issuer: root, subjectHive: child } : null },
        parentIssuer: child });
    const resolveParent = commitment => commitment === second.commitment ? { settings: second, issuer: child, subjectHive: grandchild }
        : commitment === first.commitment ? { settings: first, issuer: root, subjectHive: child } : null;
    const verified = await verifyAdvancedSettingsChain(third, grandchild, { schema, trustedRoot: anchor, subjectHive: greatGrandchild, now, resolveParent });
    assert.equal(verified.claims.delegationDepth, 1);
    assert.equal(third.claims.parentCommitment, second.commitment);

    const forbidden = overrides => issueAdvancedSettings({ ...common, issuer: grandchild, subjectHive: greatGrandchild,
        subjectId: greatGrandchild.bundle.chain.at(-1).manifest.id, trustedRoot: anchor,
        scope: second.claims.scope, budget: second.claims.budget, context: second.claims.context,
        expiresAt: "2026-12-26T00:20:00.000Z", delegationDepth: 1, parent: { settings: second, subjectHive: grandchild,
            resolveParent: commitment => commitment === first.commitment ? { settings: first, issuer: root, subjectHive: child } : null },
        parentIssuer: child, ...overrides });
    await assert.rejects(forbidden({ scope: { resources: ["synthetic://context"], actions: ["read"] } }), /scope exceeds/);
    await assert.rejects(forbidden({ budget: { invocations: 7, contextBytes: 2048, receiptRecords: 5 } }), /budget exceeds/);
    await assert.rejects(forbidden({ approvalRequired: false }), /remove a required approval/);
    await assert.rejects(forbidden({ expiresAt: expiry }), /outlive/);
    const revoked = new Set([first.commitment]);
    await assert.rejects(verifyAdvancedSettingsChain(third, grandchild, { schema, trustedRoot: anchor, subjectHive: greatGrandchild, now, revoked, resolveParent }), /locally revoked/);
    await assert.rejects(verifyAdvancedSettingsChain(third, grandchild, { schema, trustedRoot: anchor, subjectHive: greatGrandchild, now }), /parent chain/);
    await assert.rejects(verifyAdvancedSettingsChain(third, grandchild, { schema, trustedRoot: anchor, subjectHive: greatGrandchild, now,
        resolveParent, seen: new Set([third.commitment]) }), /cycle/);
});

test("Queen Bee previews allow reciprocal cooperation while rejecting execution dependency cycles", async () => {
    const queen = await freshHive("Queen");
    const queenId = queen.bundle.chain.at(-1).manifest.id;
    const plan = proposeQueenBeePlan({ queen: queenId, label: "Orchard", offspringCount: 3 });
    assert.equal(plan.mode, "synthetic-local-preview");
    plan.offspring[0].displayName = "Independent navigator";
    plan.offspring[1].role = "verification-steward";
    assert.equal(validateQueenBeePlan(plan), true);
    const family = await createQueenBeeFamily(queen, plan, schema);
    const ids = family.map(item => item.hive.bundle.chain.at(-1).manifest.id);
    assert.equal(new Set(ids).size, 3);
    assert.equal(new Set(family.map(item => item.hive.key)).size, 3);
    assert.ok(family.every(item => item.hive.bundle.chain.at(-1).manifest.lineage[0].gateway === queenId));
    const knownIds = new Set([queenId, ...ids]);
    assert.ok(family.every(item => item.cooperatesWith.every(id => knownIds.has(id))));
    assert.ok(family.every(item => Array.isArray(item.executionDependencies)));
    for (const item of family) await verifyBundle(item.hive.bundle, schema);
    const next = await freshHive("Descendant", family[0].hive);
    assert.equal(next.bundle.chain.length, 3);

    const reciprocal = structuredClone(plan);
    reciprocal.offspring[0].cooperatesWith = [reciprocal.offspring[1].draftId];
    reciprocal.offspring[1].cooperatesWith = [reciprocal.offspring[0].draftId];
    assert.equal(validateQueenBeePlan(reciprocal), true);
    const cyclic = structuredClone(plan);
    cyclic.offspring[0].executionDependencies = [cyclic.offspring[1].draftId];
    cyclic.offspring[1].executionDependencies = [cyclic.offspring[0].draftId];
    assert.throws(() => validateQueenBeePlan(cyclic), /execution dependency graph contains a cycle/);
    const selfDependent = structuredClone(plan);
    selfDependent.offspring[0].executionDependencies = [selfDependent.offspring[0].draftId];
    assert.throws(() => validateQueenBeePlan(selfDependent), /back to itself/);
    assert.throws(() => validateQueenBeePlan(proposeQueenBeePlan({ queen: queenId, offspringCount: 4 })), /one to three/);
    const escalated = structuredClone(plan);
    escalated.offspring[2].role = "root-authority";
    assert.throws(() => validateQueenBeePlan(escalated), /Unknown specialist role/);
});
