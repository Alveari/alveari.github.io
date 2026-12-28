import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { pqcExperimentIds, runPqcExperiment, validateResilienceProfile } from "./experiments.mjs";

const registry = JSON.parse(await readFile(new URL("./registry-v1.json", import.meta.url), "utf8"));
const profileSchema = JSON.parse(await readFile(new URL("./resilience-profile-v0.1.schema.json", import.meta.url), "utf8"));
const profile = { profile: "alv-pqc-resilience-profile-v0.1", version: 1, status: "experimental", identityAnchor: "genesis-gateway-id-v0.1",
    signatures: [{ algorithm: "ECDSA-P256-SHA256", role: "native-compatibility", required: true }, { algorithm: "ML-DSA-65", role: "migration-proof", required: true }],
    commitments: ["SHA-256", "SHA-384", "SHA3-512"], keyEstablishment: "ML-KEM-768", verification: "all-required-proofs", fallback: "forbidden", manifestMutation: false };

test("PQC TestLab registry is isolated, synthetic, pinned to runtime and complete", () => {
    assert.equal(registry.profile, "alv-pqc-testlab-registry-v1");
    assert.equal(registry.classification, "public-synthetic-only");
    assert.deepEqual(registry.experiments.map(item => item.id), pqcExperimentIds);
    assert.equal(registry.protocolBoundary.genesisManifestMutation, false);
    assert.equal(registry.protocolBoundary.upstreamSignatureReinterpretation, false);
    assert.equal(registry.protocolBoundary.productionKeyUse, false);
    assert.ok(registry.experiments.every(item => item.expected.length && item.limits.length && item.costModel));
});

test("experimental JSON schema declares strict profile and downgrade rules", () => {
    assert.equal(profileSchema.$schema, "https://json-schema.org/draft/2020-12/schema");
    assert.equal(profileSchema.additionalProperties, false);
    assert.deepEqual(profileSchema.properties.fallback, { const: "forbidden" });
    assert.deepEqual(profileSchema.properties.verification, { const: "all-required-proofs" });
    assert.deepEqual(profileSchema.properties.manifestMutation, { const: false });
    assert.equal(validateResilienceProfile(profile).valid, true);
});

test("resilience profile is opt-in and rejects downgrade, fallback and manifest mutation", () => {
    assert.equal(validateResilienceProfile(profile).nativeManifestChanged, false);
    assert.throws(() => validateResilienceProfile({ ...profile, fallback: "try-p256" }), /fallback/);
    assert.throws(() => validateResilienceProfile({ ...profile, verification: "any-proof" }), /fallback/);
    assert.throws(() => validateResilienceProfile({ ...profile, manifestMutation: true }), /manifest mutation/);
    assert.throws(() => validateResilienceProfile({ ...profile, signatures: [{ algorithm: "ML-DSA-65", role: "new-profile-proof", required: false }] }), /optional signature/);
    assert.throws(() => validateResilienceProfile({ ...profile, signatures: [{ algorithm: "invented-pqc", role: "new-profile-proof", required: true }] }), /unsupported signature/);
});

for (const id of pqcExperimentIds) test(`synthetic PQC experiment: ${id}`, async () => {
    const result = await runPqcExperiment(id);
    assert.equal(result.outcome, "passed");
    assert.equal(result.networkRequests, 0);
    assert.equal(result.modelCalls, 0);
    assert.equal(result.persistedPrivateMaterial, false);
    assert.ok(result.elapsedMilliseconds >= 0);
    assert.doesNotMatch(JSON.stringify(result), /privateKey|pkcs8|sharedSecretValue/iu);
});

test("CLI emits structured JSON for list and individual experiments", () => {
    const cli = new URL("../../bin/alv-pqc-testlab.mjs", import.meta.url).pathname;
    const list = spawnSync(process.execPath, [cli, "list"], { encoding: "utf8" });
    assert.equal(list.status, 0, list.stderr);
    assert.equal(JSON.parse(list.stdout).experiments.length, 6);
    const run = spawnSync(process.execPath, [cli, "run", "pqc-digest-continuity"], { encoding: "utf8" });
    assert.equal(run.status, 0, run.stderr);
    assert.equal(JSON.parse(run.stdout).result.outcome, "passed");
    const unknown = spawnSync(process.execPath, [cli, "run", "pqc-downgrade"], { encoding: "utf8" });
    assert.equal(unknown.status, 2);
});
