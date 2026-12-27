import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createGateway } from "../genesis/profile.mjs";
import { createOriginStatement, verifyOriginStatement } from "../genesis/origin.mjs";
import { createGenome, verifyGenome, proposeGenomeAmendment, signGenomeConsent, applyGenomeAmendment } from "../genesis/genome.mjs";

const schema = JSON.parse(await readFile(new URL("../genesis/gateway-manifest.schema.json", import.meta.url)));
const id = n => "urn:sha256:" + String(n).padStart(64, "0");
const signer = hive => ({ bundle: hive.bundle, key: hive.key });
const bundle = hive => ({ bundle: hive.bundle });

function policy(eligible, depth = 2) {
    return { id: "bounded-cooperation", scope: "authority-ceiling", constraints: { maxDelegationDepth: depth, approvalRequired: true },
        consent: { mode: "designated-stewards", threshold: 1, eligiblePrincipals: eligible },
        provenance: { source: "urn:synthetic:constitution-fixture", version: "fixture-v1", effectiveAt: "2026-12-28T00:00:00.000Z", evidenceCommitments: [id(99)] } };
}

test("origin sidecars keep affiliation independent from the existing Genesis cryptographic chain", async () => {
    const root = await createGateway("Independent root", schema);
    const statement = await createOriginStatement({ gatewayBundle: root.bundle, pathway: "independent", signers: [signer(root)], schema,
        organisationalAffiliations: [{ organisation: "Synthetic Research Collective", relationship: "member" }] });
    assert.equal(root.bundle.chain[0].manifest.manifestVersion, "0.1.0");
    assert.equal(root.bundle.chain[0].manifest.lineage, undefined);
    const result = await verifyOriginStatement(statement.statement, root.bundle, [bundle(root)], schema);
    assert.equal(result.cryptographicChecksPassed, true);
    assert.equal(result.authorityGranted, false);
    assert.equal(result.lineageCommitment, null);
});

test("descendant pathway mirrors signed Genesis ancestry and rejects parent substitution", async () => {
    const root = await createGateway("Root", schema), child = await createGateway("Child", schema, root), other = await createGateway("Other", schema);
    const statement = await createOriginStatement({ gatewayBundle: child.bundle, pathway: "descendant", signers: [signer(root), signer(child)], schema });
    assert.equal((await verifyOriginStatement(statement.statement, child.bundle, [bundle(root), bundle(child)], schema)).pathway, "descendant");
    const forged = structuredClone(statement.statement);
    forged.cryptographicParents[0].gateway = other.bundle.chain[0].manifest.id;
    await assert.rejects(verifyOriginStatement(forged, child.bundle, [bundle(root), bundle(child), bundle(other)], schema), /commitment mismatch|parent differs/);
});

test("experimental Genome-template, adoption, and collective founding claims require separate evidence or threshold signatures", async () => {
    const a = await createGateway("Founder A", schema), b = await createGateway("Founder B", schema);
    const genomeTemplate = await createOriginStatement({ gatewayBundle: a.bundle, pathway: "genome-template", genomeTemplateCommitment: id(7), signers: [signer(a)], schema });
    assert.equal((await verifyOriginStatement(genomeTemplate.statement, a.bundle, [bundle(a)], schema)).status, "experimental");
    const adopted = await createOriginStatement({ gatewayBundle: b.bundle, pathway: "adopted", adoptionEvidence: { adopterGateway: a.bundle.chain[0].manifest.id, evidenceCommitment: id(8) }, signers: [signer(a), signer(b)], schema });
    assert.equal((await verifyOriginStatement(adopted.statement, b.bundle, [bundle(a), bundle(b)], schema)).authorityGranted, false);
    const collective = await createOriginStatement({ gatewayBundle: a.bundle, pathway: "collectively-founded", collectiveFounders: [a.bundle.chain[0].manifest.id, b.bundle.chain[0].manifest.id], consentThreshold: 2, signers: [signer(a), signer(b)], schema });
    assert.equal((await verifyOriginStatement(collective.statement, a.bundle, [bundle(a), bundle(b)], schema)).cryptographicChecksPassed, true);
    await assert.rejects(verifyOriginStatement(collective.statement, a.bundle, [bundle(a)], schema), /attestor package/);
});

test("Genome revisions are signed, versioned, and amendment consent is individually verifiable", async () => {
    const a = await createGateway("Steward A", schema), b = await createGateway("Steward B", schema);
    const aId = a.bundle.chain[0].manifest.id, bId = b.bundle.chain[0].manifest.id;
    const genome = await createGenome({ genomeId: "research-collective", policies: [policy([aId, bId])], signers: [signer(a)], schema });
    assert.equal((await verifyGenome(genome, [bundle(a)], schema)).authorityGranted, false);
    const proposedPolicies = [policy([aId, bId], 1)];
    const proposal = await proposeGenomeAmendment(genome, proposedPolicies, { eligiblePrincipals: [aId, bId], consentThreshold: 2 });
    const consentA = await signGenomeConsent(proposal, signer(a), schema), consentB = await signGenomeConsent(proposal, signer(b), schema);
    await assert.rejects(applyGenomeAmendment({ genome, priorSignerBundles: [bundle(a)], proposal, consents: [consentA], consentBundles: [bundle(a)], signers: [signer(a)], schema }), /threshold/);
    const revised = await applyGenomeAmendment({ genome, priorSignerBundles: [bundle(a)], proposal, consents: [consentA, consentB], consentBundles: [bundle(a), bundle(b)], signers: [signer(a)], schema });
    assert.equal(revised.revision, 2);
    assert.deepEqual(revised.parentCommitments, [genome.commitment]);
    assert.equal((await verifyGenome(revised, [bundle(a)], schema, { consentBundles: [bundle(a), bundle(b)] })).valid, true);
    await assert.rejects(verifyGenome(revised, [bundle(a)], schema, { consentBundles: [bundle(a)] }), /consent package is missing/);
});

test("critical custom Genome extensions fail closed until a consumer declares support", async () => {
    const root = await createGateway("Extension steward", schema);
    const genome = await createGenome({ genomeId: "custom-policy", policies: [policy([root.bundle.chain[0].manifest.id])],
        extensions: { "urn:example:jurisdiction-pack": { critical: true, value: { profile: "fixture" } } },
        knownExtensions: new Set(["urn:example:jurisdiction-pack"]), signers: [signer(root)], schema });
    await assert.rejects(verifyGenome(genome, [bundle(root)], schema), /Unsupported critical/);
    assert.equal((await verifyGenome(genome, [bundle(root)], schema, { knownExtensions: new Set(["urn:example:jurisdiction-pack"]) })).valid, true);
});
