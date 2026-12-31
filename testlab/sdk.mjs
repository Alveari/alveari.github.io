import { readFile, mkdir, open, lstat, readdir, rm, rename } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, basename, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import * as workshop from "../genesis/sdk.mjs";
import { executeScenario, experimentCommitment, newRunId } from "./scenarios.mjs";

export { experimentCommitment };

export * from "../genesis/sdk.mjs";
export const testLabProfile = "alv-testlab-request-v1";
const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const registry = JSON.parse(await readFile(new URL("./registry-v1.json", import.meta.url), "utf8"));
const presets = JSON.parse(await readFile(new URL("./presets.json", import.meta.url), "utf8"));
const permittedExperiments = new Map(registry.experiments.map(item => [item.id, item]));

export function listExperiments() {
    return { profile: registry.profile, version: registry.version, protocolVersions: structuredClone(registry.protocolVersions),
        experiments: registry.experiments.map(({ id, hypothesis, variables, expected, limits }) => ({ id, hypothesis, variables, expected, limits })) };
}

export function listPresets() { return structuredClone(presets); }

function boundedOptions(experiment, options) {
    if (!options || typeof options !== "object" || Array.isArray(options)
        || Object.keys(options).some(key => !["preset", "generations", "branching", "purpose"].includes(key))) throw new Error("Experiment options contain unsupported fields.");
    const preset = options.preset ?? "research-collective";
    if (!Object.hasOwn(presets.presets, preset)) throw new Error("Unknown TestLab preset.");
    const defaults = presets.presets[preset];
    const generations = options.generations ?? defaults.family.generations;
    const branching = options.branching ?? defaults.family.branching;
    const purpose = options.purpose ?? defaults.purpose;
    if (typeof purpose !== "string" || !purpose.trim() || purpose.length > 240) throw new Error("Experiment purpose must be a bounded nonempty string.");
    if (experiment === "queen-bee-family") {
        if (!Number.isInteger(generations) || generations < 1 || generations > 3 || !Number.isInteger(branching) || branching < 1 || branching > 3)
            throw new Error("Queen Bee experiments support one to three generations and one to three offspring per Hive.");
        let total = 0, level = 1;
        for (let index = 0; index < generations; index++) { level *= branching; total += level; }
        if (total > 39) throw new Error("Family sweep exceeds the 39-offspring local ceiling.");
    }
    return { preset, generations, branching, purpose };
}

export async function runExperiment(id, options = {}) {
    const definition = permittedExperiments.get(id);
    if (!definition) throw new Error("Experiment id is not present in the machine-readable registry.");
    const config = boundedOptions(id, options), started = performance.now();
    let result, outcome = "passed";
    try { result = await executeScenario(id, config); }
    catch (error) {
        outcome = "failed";
        result = { checks: [{ label: "scenario execution", result: "fail", detail: String(error?.message ?? error).slice(0, 500) }], observed: [], keyPairs: null };
    }
    const body = {
        profile: "alv-testlab-research-record-v1", version: 1, classification: "public-synthetic-only",
        runId: newRunId(), experimentId: id, hypothesis: definition.hypothesis,
        configuration: config, protocolVersions: structuredClone(registry.protocolVersions), sourcePins: structuredClone(registry.sourcePins),
        expected: definition.expected, actual: result, outcome,
        epistemicStatus: outcome === "passed" ? "demonstrated-by-local-synthetic-test" : "failed-local-synthetic-test",
        theoreticalImplications: "Not established by this experiment.",
        computationalCost: { identityKeyPairsGenerated: result.keyPairs, elapsedMilliseconds: Math.round(performance.now() - started), networkRequests: 0, modelCalls: 0, paidServices: 0 },
        verificationLimitations: definition.limits,
        provenance: { harness: testLabProfile, registry: registry.profile, noPrivateKeyMaterialStored: true }
    };
    const safeBody = JSON.parse(JSON.stringify(body));
    return { ...safeBody, evidenceCommitment: await experimentCommitment(safeBody) };
}

export async function sweepExperiment(id, options = {}, values = {}) {
    const keys = Object.keys(values);
    if (!keys.length || keys.some(key => !["generations", "branching", "preset"].includes(key))) throw new Error("Sweep supports only preset, generations and branching variables.");
    if (keys.some(key => !Array.isArray(values[key]) || values[key].length < 1 || values[key].length > 4)) throw new Error("Each sweep dimension must contain one to four values.");
    const count = keys.reduce((total, key) => total * values[key].length, 1);
    if (count > 12) throw new Error("A sweep is limited to twelve scenarios.");
    const configurations = [{}];
    for (const key of keys) {
        const next = [];
        for (const config of configurations) for (const value of values[key]) next.push({ ...config, [key]: value });
        configurations.splice(0, configurations.length, ...next);
    }
    const runs = [];
    for (const config of configurations) runs.push(await runExperiment(id, { ...options, ...config }));
    return { profile: "alv-testlab-sweep-v1", experimentId: id, scenarios: runs.length, runs };
}

/** Run a declarative composite made only from registered local scenarios. */
export async function runExperimentDefinition(definition) {
    const fields = ["profile", "version", "id", "hypothesis", "steps", "expected", "source"];
    if (!definition || typeof definition !== "object" || Array.isArray(definition)
        || Object.keys(definition).length !== fields.length || fields.some(key => !Object.hasOwn(definition, key))) throw new Error("Composite definition has missing or unknown fields.");
    if (definition.profile !== "alv-testlab-composite-definition-v1" || definition.version !== 1
        || !/^[a-z0-9][a-z0-9-]{0,63}$/u.test(definition.id) || typeof definition.hypothesis !== "string" || !definition.hypothesis.trim()
        || !Array.isArray(definition.steps) || definition.steps.length < 1 || definition.steps.length > 8
        || !Array.isArray(definition.expected) || definition.expected.length < 1 || definition.expected.some(item => typeof item !== "string")
        || typeof definition.source !== "string" || !definition.source.trim()) throw new Error("Malformed or unbounded composite definition.");
    const started = performance.now(), runs = [];
    for (const step of definition.steps) {
        if (!step || Object.keys(step).some(key => !["experimentId", "options"].includes(key)) || typeof step.experimentId !== "string") throw new Error("Composite step may name only a registered experiment and its options.");
        runs.push(await runExperiment(step.experimentId, step.options ?? {}));
    }
    const outcome = runs.every(run => run.outcome === "passed") ? "passed" : "failed";
    const body = { profile: "alv-testlab-research-record-v1", version: 1, classification: "public-synthetic-only", runId: newRunId(),
        experimentId: definition.id, hypothesis: definition.hypothesis, configuration: { composite: true, steps: definition.steps },
        protocolVersions: structuredClone(registry.protocolVersions), sourcePins: structuredClone(registry.sourcePins), expected: definition.expected,
        actual: { checks: runs.flatMap(run => run.actual.checks), observed: runs.map(run => ({ experimentId: run.experimentId, evidenceCommitment: run.evidenceCommitment, outcome: run.outcome })), keyPairs: runs.reduce((sum, run) => sum + (run.computationalCost.identityKeyPairsGenerated ?? 0), 0) },
        outcome, epistemicStatus: outcome === "passed" ? "demonstrated-by-local-synthetic-test" : "failed-local-synthetic-test",
        theoreticalImplications: "Not established by this experiment.", computationalCost: { identityKeyPairsGenerated: runs.reduce((sum, run) => sum + (run.computationalCost.identityKeyPairsGenerated ?? 0), 0), elapsedMilliseconds: Math.round(performance.now() - started), networkRequests: 0, modelCalls: 0, paidServices: 0 },
        verificationLimitations: ["Composite steps run independently with fresh keys; this definition demonstrates a repeatable suite, not shared-identity interoperability.", "See each child record for protocol-specific verification limits."],
        provenance: { harness: testLabProfile, registry: registry.profile, noPrivateKeyMaterialStored: true, childEvidence: runs.map(run => run.evidenceCommitment) } };
    const safeBody = JSON.parse(JSON.stringify(body));
    return { ...safeBody, evidenceCommitment: await experimentCommitment(safeBody) };
}

function stateDirectory() { return join(tmpdir(), `alv-testlab-disposable-${process.getuid?.() ?? "local"}`); }
function validateStatePath(directory) {
    const resolved = resolve(directory), base = basename(resolved), prefix = `alv-testlab-disposable-${process.getuid?.() ?? "local"}`;
    if (resolve(resolved, "..") !== resolve(tmpdir()) || (base !== prefix && !base.startsWith(`${prefix}-`)))
        throw new Error("Disposable state path must be a dedicated TestLab directory directly under the OS temporary directory.");
    return resolved;
}
const markerName = "owner.json";
const markerValue = { profile: "alv-testlab-disposable-state-v1", version: 1, contains: "temporary-testlab-metadata-only" };

export async function initializeDisposableState({ directory: requestedDirectory = stateDirectory() } = {}) {
    const directory = validateStatePath(requestedDirectory);
    try { await mkdir(directory, { mode: 0o700 }); }
    catch (error) { if (error.code !== "EEXIST") throw error; }
    const info = await lstat(directory);
    if (!info.isDirectory() || info.isSymbolicLink()) throw new Error("Refusing a non-directory or symlink TestLab state path.");
    const entries = await readdir(directory);
    if (entries.length === 0) {
        const handle = await open(join(directory, markerName), "wx", 0o600);
        try { await handle.writeFile(`${JSON.stringify(markerValue)}\n`, "utf8"); await handle.sync(); } finally { await handle.close(); }
    } else {
        if (entries.length !== 1 || entries[0] !== markerName) throw new Error("Disposable TestLab state contains unexpected files; no data was changed.");
        const mark = JSON.parse(await readFile(join(directory, markerName), "utf8"));
        if (JSON.stringify(mark) !== JSON.stringify(markerValue)) throw new Error("Disposable TestLab marker does not match; no data was changed.");
    }
    return { path: directory, created: entries.length === 0, privateKeysPersisted: false };
}

export async function resetDisposableState({ confirmation, directory: requestedDirectory = stateDirectory() } = {}) {
    if (confirmation !== "erase-disposable-testlab") throw new Error("Reset requires confirmation=erase-disposable-testlab.");
    const directory = validateStatePath(requestedDirectory);
    const info = await lstat(directory).catch(error => error.code === "ENOENT" ? null : Promise.reject(error));
    if (!info) return { erased: false, reason: "no disposable TestLab state exists", privateKeysPersisted: false };
    if (!info.isDirectory() || info.isSymbolicLink())
        throw new Error("Refusing to erase a path outside the disposable TestLab boundary.");
    const entries = await readdir(directory);
    if (entries.length !== 1 || entries[0] !== markerName) throw new Error("Disposable state has unexpected files; refusing erase to preserve user data.");
    const marker = JSON.parse(await readFile(join(directory, markerName), "utf8"));
    if (JSON.stringify(marker) !== JSON.stringify(markerValue)) throw new Error("Disposable state marker mismatch; refusing erase.");
    await rm(directory, { recursive: true, force: false });
    return { erased: true, scope: "marked TestLab temporary directory only", privateKeysPersisted: false,
        researchRecordsPreserved: true, note: "In-process key references are released by each run; secure memory zeroization is not guaranteed." };
}

export async function saveResearchRecord(record, name) {
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}\.json$/u.test(name)) throw new Error("Research record name must be a simple .json filename.");
    if (record?.profile !== "alv-testlab-research-record-v1" || record.classification !== "public-synthetic-only") throw new Error("Only sanitized TestLab records can be retained.");
    const directory = join(root, "research", "experiments", "testlab", "records");
    await mkdir(directory, { recursive: true, mode: 0o755 });
    const info = await lstat(directory);
    if (!info.isDirectory() || info.isSymbolicLink()) throw new Error("Research record directory is not a regular directory.");
    const handle = await open(join(directory, name), "wx", 0o644);
    try { await handle.writeFile(`${JSON.stringify(record, null, 2)}\n`, "utf8"); await handle.sync(); } finally { await handle.close(); }
    const indexPath = join(directory, "index.json"), lockPath = join(directory, ".index.lock");
    const lock = await open(lockPath, "wx", 0o600).catch(error => { throw new Error(error.code === "EEXIST" ? "Research record index is locked; record saved, index update needs retry." : error.message); });
    try {
        let index = { profile: "alv-testlab-record-index-v1", version: 1, records: [] };
        try {
            const indexInfo = await lstat(indexPath);
            if (!indexInfo.isFile() || indexInfo.isSymbolicLink()) throw new Error("Research record index is not a regular file.");
            index = JSON.parse(await readFile(indexPath, "utf8"));
            if (index.profile !== "alv-testlab-record-index-v1" || index.version !== 1 || !Array.isArray(index.records)) throw new Error("Research record index has an unsupported profile.");
        } catch (error) { if (error.code !== "ENOENT") throw error; }
        if (!index.records.some(item => item.file === name)) index.records.push({ file: name, experimentId: record.experimentId, evidenceCommitment: record.evidenceCommitment });
        const temporary = join(directory, `.${name}.${process.pid}.index.tmp`), tempHandle = await open(temporary, "wx", 0o644);
        try { await tempHandle.writeFile(`${JSON.stringify(index, null, 2)}\n`, "utf8"); await tempHandle.sync(); } finally { await tempHandle.close(); }
        await rename(temporary, indexPath);
    } finally { await lock.close(); await rm(lockPath, { force: true }); }
    return { path: `research/experiments/testlab/records/${name}`, evidenceCommitment: record.evidenceCommitment };
}

export const workshopSdk = workshop;
