import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { validateHiveOrganisation } from "../hive/organisation.mjs";

const schema = JSON.parse(await readFile(new URL("../hive/organisation-v0.1-experimental.schema.json", import.meta.url)));
const attribution = JSON.parse(await readFile(new URL("../genesis/interop/upstream-attribution-v0.1.json", import.meta.url)));
const hive = () => ({ profile: "alv-hive-organisation-v0.1-experimental", version: 1, hiveId: "hive:research",
    identity: { profile: "external-identity-reference-v0.1", reference: "synthetic:collective" }, genomes: [],
    members: [{ identity: "member:a", roles: ["researcher"] }, { identity: "member:b", roles: ["reviewer"] }],
    relationships: [], adapters: [], provenance: { source: "synthetic fixture", version: "1", createdAt: "2026-12-28T00:00:00.000Z" } });

test("chain-agnostic Hive organisations accept reciprocal cooperation without implying authority", () => {
    const value = hive();
    value.relationships = [{ kind: "cooperation", from: "member:a", to: "member:b" }, { kind: "cooperation", from: "member:b", to: "member:a" }];
    assert.equal(validateHiveOrganisation(value).authorityGranted, false);
    assert.equal(schema.properties.adapters.maxItems, 64);
});

test("Hive execution and organisational dependency cycles fail closed", () => {
    for (const kind of ["execution-dependency", "parent-organisation"]) {
        const value = hive();
        value.relationships = [{ kind, from: "member:a", to: "member:b" }, { kind, from: "member:b", to: "member:a" }];
        assert.throws(() => validateHiveOrganisation(value), /cycle/);
    }
});

test("Hive rejects unknown relationships and duplicate members", () => {
    const unknown = hive(); unknown.relationships = [{ kind: "owns", from: "member:a", to: "member:b" }];
    assert.throws(() => validateHiveOrganisation(unknown), /Malformed or out-of-scope/);
    const duplicate = hive(); duplicate.members.push({ identity: "member:a", roles: [] });
    assert.throws(() => validateHiveOrganisation(duplicate), /Duplicate Hive member/);
});

test("upstream protocols remain attributed with distinct signature and licensing boundaries", () => {
    assert.deepEqual(attribution.protocols.map(item => item.name), ["Agent Aware Starter / AAA", "PCP", "Context Layer", "Legatus", "Hive.bnb"]);
    assert.match(attribution.signatureBoundary, /remain distinct/);
    assert.match(attribution.protocols.at(-1).license, /custom/i);
});
