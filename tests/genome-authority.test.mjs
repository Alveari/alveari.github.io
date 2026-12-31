import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createGateway } from "../genesis/profile.mjs";
import { createGenome } from "../genesis/genome.mjs";
import { evaluateGenomeAuthority, verifyGenomeInheritance } from "../genesis/genome-authority.mjs";

const schema = JSON.parse(await readFile(new URL("../genesis/gateway-manifest.schema.json", import.meta.url)));
const signer = hive => ({ bundle: hive.bundle, key: hive.key });
const bundle = hive => ({ bundle: hive.bundle });
const authorityPolicy = (id, allowedActions, maxDelegationDepth = 2) => ({
    id, scope: "authority-ceiling", constraints: { allowedActions, allowedResources: ["synthetic://records"], maxDelegationDepth },
    consent: { mode: "founder", threshold: 1, eligiblePrincipals: [] },
    provenance: { source: "synthetic://charter", version: "1", effectiveAt: "2026-12-28T00:00:00.000Z" }
});

test("descendants retain every signed ancestor Genome ceiling even when a child revision proposes wider policy", async () => {
    const founder = await createGateway("Synthetic Genome founder", schema);
    const parent = await createGenome({ genomeId: "research-hive", policies: [authorityPolicy("founder-ceiling", ["read"], 1)], signers: [signer(founder)], schema });
    const child = await createGenome({ genomeId: "research-hive", revision: 2, parentCommitments: [parent.commitment],
        policies: [authorityPolicy("child-proposal", ["read", "write"], 8)], signers: [signer(founder)], schema });
    const chain = await verifyGenomeInheritance([parent, child], [bundle(founder)], schema);
    assert.equal(evaluateGenomeAuthority(chain, { action: "read", resource: "synthetic://records", delegationDepth: 1, approvalRequired: false }).allowed, true);
    assert.throws(() => evaluateGenomeAuthority(chain, { action: "write", resource: "synthetic://records", delegationDepth: 1, approvalRequired: false }), /action ceiling denied/);
    assert.throws(() => evaluateGenomeAuthority(chain, { action: "read", resource: "synthetic://records", delegationDepth: 2, approvalRequired: false }), /delegation ceiling denied/);
});

test("Genome inheritance requires verified parents in topological order and rejects unknown authority constraints", async () => {
    const founder = await createGateway("Synthetic Genome founder", schema);
    const child = await createGenome({ genomeId: "missing-parent", revision: 2, parentCommitments: ["urn:sha256:" + "a".repeat(64)],
        policies: [authorityPolicy("child", ["read"])], signers: [signer(founder)], schema });
    await assert.rejects(verifyGenomeInheritance([child], [bundle(founder)], schema), /parent is missing/);
    const malformed = structuredClone(child);
    malformed.policies[0].constraints.unboundedAction = true;
    assert.throws(() => evaluateGenomeAuthority([malformed], { action: "read", resource: "synthetic://records", delegationDepth: 0, approvalRequired: false }), /fails closed/);
});
