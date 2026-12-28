import test from "node:test";
import assert from "node:assert/strict";
import { readFile, mkdtemp, writeFile, access, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import * as workshop from "../genesis/sdk.mjs";
import * as genesisProfile from "../genesis/profile.mjs";
import { handleTestLabRequest } from "../testlab/adapter.mjs";
import { experimentCommitment, initializeDisposableState, listExperiments, resetDisposableState, runExperiment, runExperimentDefinition, saveResearchRecord, sweepExperiment, workshopSdk } from "../testlab/sdk.mjs";

const registry = JSON.parse(await readFile(new URL("../testlab/registry-v1.json", import.meta.url), "utf8"));
const definition = JSON.parse(await readFile(new URL("../testlab/definitions/authority-context-governance.json", import.meta.url), "utf8"));

test("TestLab registry exposes all isolated modules, protocol versions, pins, costs and limitations", () => {
    assert.equal(registry.profile, "alv-testlab-experiment-registry-v1");
    assert.equal(registry.experiments.length, 9, "the registry contains eight standalone experiments and one combined flow");
    assert.equal(new Set(registry.experiments.map(item => item.id)).size, registry.experiments.length);
    assert.deepEqual(registry.experiments.map(item => item.id), ["genesis-lineage", "queen-bee-family", "authority-delegation", "cooperation-topology", "genome-modifiers", "memory-access", "protocol-adapters", "legatus-journal", "combined-flow"]);
    assert.equal(registry.sourcePins.pcp, "cc84982fb57c9a8f4d3a90a023fde10747a2662b");
    assert.ok(Object.keys(registry.protocolVersions).includes("legatus"));
    for (const entry of registry.experiments) assert.ok(entry.hypothesis && entry.expected.length && entry.limits.length && entry.costModel);
});

test("machine SDK preserves every current Genesis Workshop SDK export", () => {
    for (const [name, exported] of Object.entries(workshop)) assert.equal(workshopSdk[name], exported, `Workshop SDK export ${name} survives unchanged`);
    for (const name of ["maxDepth", "maxFileBytes", "canonical", "parseFile", "validateManifest", "createGateway", "verifyBundle", "exportKey", "restoreKey", "issueGrant", "readStatus"])
        assert.equal(workshop[name], genesisProfile[name], `core Genesis primitive is not exposed unchanged: ${name}`);
});

test("independent scenarios generate fresh key pairs and retain sanitized, committed evidence", async () => {
    for (const item of registry.experiments) {
        const first = await runExperiment(item.id, { preset: "personal-companion" });
        const second = await runExperiment(item.id, { preset: "personal-companion" });
        assert.equal(first.outcome, "passed", `${item.id}: ${JSON.stringify(first.actual)}`);
        assert.equal(second.outcome, "passed", item.id);
        assert.notEqual(first.runId, second.runId);
        assert.notEqual(first.evidenceCommitment, second.evidenceCommitment);
        assert.equal(first.computationalCost.networkRequests, 0);
        assert.equal(first.computationalCost.modelCalls, 0);
        assert.equal(first.computationalCost.paidServices, 0);
        assert.equal(first.provenance.noPrivateKeyMaterialStored, true);
        assert.equal(first.evidenceCommitment, await experimentCommitment(Object.fromEntries(Object.entries(first).filter(([key]) => key !== "evidenceCommitment"))));
        const roundTrip = JSON.parse(JSON.stringify(first)), { evidenceCommitment, ...safeBody } = roundTrip;
        assert.equal(evidenceCommitment, await experimentCommitment(safeBody), `${item.id} evidence survives JSON serialization`);
        assert.doesNotMatch(JSON.stringify(first), /"(?:privateKey|private_key|pkcs8|password|secretValue)"\s*:/iu);
    }
});

test("Queen Bee scale sweeps stay bounded and produce distinct disposable identities", async () => {
    const sweep = await sweepExperiment("queen-bee-family", { preset: "research-collective" }, { generations: [1, 2, 3], branching: [1, 2] });
    assert.equal(sweep.scenarios, 6);
    assert.ok(sweep.runs.every(run => run.outcome === "passed"));
    for (const run of sweep.runs) {
        const { generations, branching } = run.configuration;
        const expectedOffspring = Array.from({ length: generations }, (_, index) => branching ** (index + 1)).reduce((sum, level) => sum + level, 0);
        const offspring = run.actual.observed[0].offspring;
        assert.equal(offspring.length, expectedOffspring, `g=${generations}, b=${branching}: materialized offspring count`);
        assert.equal(new Set(offspring.map(item => item.identityId)).size, expectedOffspring, `g=${generations}, b=${branching}: offspring identities are distinct`);
        assert.equal(run.actual.keyPairs, expectedOffspring + 1, `g=${generations}, b=${branching}: count includes root and all offspring`);
        assert.equal(run.computationalCost.identityKeyPairsGenerated, expectedOffspring + 1, `g=${generations}, b=${branching}: reported key-pair cost`);
    }
    const fourteenOffspring = sweep.runs.find(run => run.configuration.generations === 3 && run.configuration.branching === 2);
    assert.equal(fourteenOffspring.actual.observed[0].offspring.length, 14);
    assert.equal(fourteenOffspring.computationalCost.identityKeyPairsGenerated, 15, "one root plus fourteen offspring");
    await assert.rejects(sweepExperiment("queen-bee-family", {}, { generations: [1, 2, 3, 4], branching: [1, 2, 3, 4] }), /twelve/);
    await assert.rejects(runExperiment("queen-bee-family", { generations: 4, branching: 1 }), /one to three generations/);
});

test("data-only composite definitions run registered experiments and reject script or path fields", async () => {
    const result = await runExperimentDefinition(definition);
    assert.equal(result.outcome, "passed");
    assert.equal(result.actual.observed.length, definition.steps.length);
    await assert.rejects(runExperimentDefinition({ ...definition, script: "process.exit(1)" }), /unknown fields/);
    await assert.rejects(runExperimentDefinition({ ...definition, steps: [{ experimentId: "../secret", options: {} }] }), /not present/);
});

test("JSON request adapter rejects unknown actions and malformed input", async () => {
    const listing = await handleTestLabRequest({ profile: "alv-testlab-request-v1", version: 1, operation: "list" });
    assert.equal(listing.result.experiments.experiments.length, registry.experiments.length);
    await assert.rejects(handleTestLabRequest({ profile: "alv-testlab-request-v1", version: 1, operation: "run", experimentId: "genesis-lineage", shell: "rm -rf /" }), /unsupported|Malformed/iu);
    await assert.rejects(handleTestLabRequest({ profile: "alv-testlab-request-v1", version: 1, operation: "spawn-agent" }), /Supported operations/);
});

test("reset erases only a marked disposable TestLab temp directory and preserves other data", async () => {
    const directory = await mkdtemp(join(tmpdir(), `alv-testlab-disposable-${process.getuid?.() ?? "local"}-test-`));
    const unrelated = join(tmpdir(), `alv-testlab-preserve-${process.pid}-${Date.now()}.txt`);
    try {
        await initializeDisposableState({ directory });
        await writeFile(unrelated, "preserve", { flag: "wx" });
        await assert.rejects(resetDisposableState({ confirmation: "yes", directory }), /confirmation/);
        await writeFile(join(directory, "unexpected.txt"), "not owned by TestLab", { flag: "wx" });
        await assert.rejects(resetDisposableState({ confirmation: "erase-disposable-testlab", directory }), /unexpected/);
        await rm(join(directory, "unexpected.txt"));
        const result = await resetDisposableState({ confirmation: "erase-disposable-testlab", directory });
        assert.equal(result.erased, true);
        await assert.rejects(access(directory));
        assert.equal(await readFile(unrelated, "utf8"), "preserve");
    } finally {
        await rm(directory, { recursive: true, force: true });
        await rm(unrelated, { force: true });
    }
});

test("CLI emits JSON, runs a sweep and handles explicit reset", async () => {
    const cli = new URL("../bin/alv-testlab.mjs", import.meta.url);
    const run = (...args) => spawnSync(process.execPath, [cli.pathname, ...args], { encoding: "utf8" });
    const lineage = run("run", "genesis-lineage", "--preset", "personal-companion");
    assert.equal(lineage.status, 0, lineage.stderr);
    assert.equal(JSON.parse(lineage.stdout).result.outcome, "passed");
    const sweep = run("sweep", "queen-bee-family", "--generations", "1,2", "--branching", "1");
    assert.equal(sweep.status, 0, sweep.stderr);
    assert.equal(JSON.parse(sweep.stdout).result.scenarios, 2);
    const definitionRun = run("run-definition", "testlab/definitions/authority-context-governance.json");
    assert.equal(definitionRun.status, 0, definitionRun.stderr);
    assert.equal(JSON.parse(definitionRun.stdout).result.outcome, "passed");
    const reset = run("reset", "--confirm-disposable");
    assert.equal(reset.status, 0, reset.stderr);
    assert.equal(JSON.parse(reset.stdout).result.erased, true);
    assert.notEqual(run("reset").status, 0);
});

test("sanitized research record persistence is append-only and indexed", async () => {
    const record = await runExperiment("genesis-lineage", { preset: "personal-companion" });
    const name = `testlab-test-${process.pid}-${Date.now()}.json`;
    const saved = await saveResearchRecord(record, name);
    assert.equal(saved.evidenceCommitment, record.evidenceCommitment);
    const index = JSON.parse(await readFile(new URL(`../research/experiments/testlab/records/${name}`, import.meta.url), "utf8"));
    assert.equal(index.profile, "alv-testlab-research-record-v1");
    await assert.rejects(saveResearchRecord(record, name), /EEXIST/);
    await rm(new URL(`../research/experiments/testlab/records/${name}`, import.meta.url), { force: true });
    const indexPath = new URL("../research/experiments/testlab/records/index.json", import.meta.url);
    const data = JSON.parse(await readFile(indexPath, "utf8"));
    data.records = data.records.filter(item => item.file !== name);
    await writeFile(indexPath, `${JSON.stringify(data, null, 2)}\n`);
});
