import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";

const registry = JSON.parse(await readFile(new URL("../protocols/registry-v1.json", import.meta.url), "utf8"));
const schema = JSON.parse(await readFile(new URL("../protocols/registry-v1.schema.json", import.meta.url), "utf8"));

test("protocol registry satisfies its explicit machine contract and preserves every source pin/license", () => {
    assert.equal(registry.profile, schema.properties.profile.const);
    assert.equal(registry.version, schema.properties.version.const);
    assert.equal(registry.classification, "public");
    assert.ok(registry.protocols.length >= 14);
    assert.equal(new Set(registry.protocols.map(item => item.name)).size, registry.protocols.length);
    for (const protocol of registry.protocols) {
        for (const property of schema.$defs.protocol.required) assert.ok(Object.hasOwn(protocol, property), `${protocol.name}: missing ${property}`);
        assert.ok(protocol.upstreamRepositories.length > 0);
        for (const repo of protocol.upstreamRepositories) {
            assert.match(repo.url, /^https:\/\//);
            assert.ok(repo.pinnedVersion.length > 0);
            assert.ok(repo.license.length > 0);
        }
    }
});

test("external Legatus, PCP, Context Layer and AAA identity stays distinct from Alvearium adapters", () => {
    for (const name of ["Legatus", "PCP", "Context Layer", "AAA / Agent Aware Starter"]) {
        const entry = registry.protocols.find(protocol => protocol.name === name);
        assert.ok(entry, `${name} provenance entry missing`);
        assert.match(entry.origin, /External/);
        assert.ok(entry.integrationMethod.length > 0);
        assert.ok(entry.implementationBoundaries.length > 0);
        assert.ok(entry.verificationStatus.length > 0);
        assert.ok(entry.knownLimitations.length > 0);
    }
    const legatus = registry.protocols.find(protocol => protocol.name === "Legatus");
    assert.match(legatus.integrationMethod, /native/);
    assert.match(registry.protocols.find(protocol => protocol.name === "Hive").knownLimitations.join(" "), /authority/);
    assert.match(registry.protocols.find(protocol => protocol.name === "Context Layer").upstreamRepositories[0].license, /Apache-2\.0/);
});

test("generated docs and Workshop data match the registry exactly", () => {
    const result = spawnSync(process.execPath, ["scripts/generate-protocol-provenance.mjs", "--check"], { encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /Verified 4 provenance artifacts from 14 canonical registry entries/);
});

test("public discovery keeps action_root none and links registry provenance", async () => {
    const [agents, instructions, siteGuide, genesisGuide, agentGuide, site, workshop, agentRules] = await Promise.all([
        "../.well-known/agents.json", "../.well-known/ai-instructions.json", "../llms.txt", "../genesis/llms.txt", "../agents/llms.txt", "../index.html", "../genesis/index.html", "../AGENTS.md"
    ].map(path => readFile(new URL(path, import.meta.url), "utf8")));
    const card = JSON.parse(agents);
    assert.equal(card.agent_card.endpoints.action_root, "none");
    assert.match(instructions, /canonical protocol provenance registry/);
    for (const phrase of ["original protocol names", "downstream", "upstream", "license", "interoperability adapter"]) assert.match(agentRules, new RegExp(phrase, "i"));
    for (const text of [siteGuide, genesisGuide, agentGuide, site, workshop]) assert.match(text, /protocols\/registry-v1\.json|protocol provenance/i);
});

test("project index and continuity record keep queued work and roadmap versioned", async () => {
    const [index, indexSchema, state, stateSchema, roadmap] = await Promise.all([
        "../memory-commons/projects/index.json", "../memory-commons/schema/project-index-v1.schema.json",
        "../memory-commons/projects/alv-provenance-001.json", "../memory-commons/schema/work-order-state-v1.schema.json", "../ROADMAP.md"
    ].map(path => readFile(new URL(path, import.meta.url), "utf8")));
    const project = JSON.parse(index), ps = JSON.parse(state);
    assert.equal(ps.profile, stateSchema && JSON.parse(stateSchema).properties.profile.const);
    assert.equal(project.profile, JSON.parse(indexSchema).properties.profile.const);
    for (const id of ["ALV-PROVENANCE-001", "ALV-VAULT-001", "ALV-REALITY-001", "WGL-HIVE-001"]) assert.ok(project.workstreams.some(item => item.id === id));
    for (const item of project.workstreams) assert.ok(["queued", "in-progress", "draft-pr", "accepted", "blocked"].includes(item.status));
    assert.match(roadmap, /ALV-VAULT-001/);
    assert.match(roadmap, /ALV-REALITY-001/);
    assert.match(roadmap, /WGL-HIVE-001/);
});
