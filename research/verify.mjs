import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";

const catalogue = JSON.parse(await readFile(new URL("./catalogue.json", import.meta.url), "utf8"));
const catalogueSchema = JSON.parse(await readFile(new URL("./catalogue.schema.json", import.meta.url), "utf8"));
if (catalogue.profile !== catalogueSchema.properties.profile.const || catalogue.version !== catalogueSchema.properties.version.const || catalogue.classification !== "public") throw new Error("Research catalogue profile mismatch.");
if (!Array.isArray(catalogue.modules) || new Set(catalogue.modules.map(module => module.id)).size !== catalogue.modules.length) throw new Error("Research module IDs must be unique.");
for (const module of catalogue.modules) {
    if (!module.id || !module.name || !module.maturity || !module.canonicalSource.startsWith("https://") || !module.implementation.startsWith("https://")
        || !module.licenseStatus || !module.capabilities.length || !module.limitations.length) throw new Error(`Incomplete research module: ${module.id ?? "unknown"}`);
}
const experiment = JSON.parse(await readFile(new URL("./experiments/genome-inheritance.json", import.meta.url), "utf8"));
const schema = JSON.parse(await readFile(new URL("./experiments/reproducibility.schema.json", import.meta.url), "utf8"));
if (experiment.profile !== schema.properties.profile.const || experiment.networkRequired !== false || experiment.externalExecution !== false || experiment.privateKeysPersisted !== false) throw new Error("Experiment boundary mismatch.");
const claims = { ...experiment }; delete claims.commitment;
const commitment = "sha256:" + createHash("sha256").update(JSON.stringify(claims)).digest("hex");
if (commitment !== experiment.commitment) throw new Error("Synthetic experiment commitment mismatch.");
for (const relative of [experiment.implementation, experiment.testPath]) {
    await readFile(new URL("../" + relative, import.meta.url));
}
if (experiment.procedure.command !== `node --test ${experiment.testPath}`) throw new Error("Experiment command and test path disagree.");

const testlabRegistry = JSON.parse(await readFile(new URL("../testlab/registry-v1.json", import.meta.url), "utf8"));
const testlabSchema = JSON.parse(await readFile(new URL("../testlab/registry-v1.schema.json", import.meta.url), "utf8"));
if (testlabRegistry.profile !== testlabSchema.properties.profile.const || testlabRegistry.version !== testlabSchema.properties.version.const
    || testlabRegistry.classification !== "public-synthetic-only" || !Array.isArray(testlabRegistry.experiments) || !testlabRegistry.sourcePins)
    throw new Error("TestLab registry profile or evidence requirements mismatch.");
for (const item of testlabRegistry.experiments) if (!item.hypothesis || !item.expected?.length || !item.variables || !item.costModel || !item.limits?.length)
    throw new Error(`Incomplete TestLab experiment ${item.id}`);
for (const pin of Object.values(testlabRegistry.sourcePins)) if (!/^[0-9a-f]{40}$/u.test(pin)) throw new Error("TestLab source pin is not a full commit hash.");
const recordsIndex = JSON.parse(await readFile(new URL("./experiments/testlab/records/index.json", import.meta.url), "utf8"));
if (recordsIndex.profile !== "alv-testlab-record-index-v1" || !Array.isArray(recordsIndex.records) || new Set(recordsIndex.records.map(item => item.file)).size !== recordsIndex.records.length)
    throw new Error("TestLab record index is malformed or duplicated.");
const canonical = value => Array.isArray(value) ? `[${value.map(canonical).join(",")}]`
    : value && typeof value === "object" ? `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonical(value[key])}`).join(",")}}` : JSON.stringify(value);
for (const item of recordsIndex.records) {
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}\.json$/u.test(item.file)) throw new Error("Unsafe TestLab record path in index.");
    const record = JSON.parse(await readFile(new URL(`./experiments/testlab/records/${item.file}`, import.meta.url), "utf8"));
    const { evidenceCommitment, ...body } = record;
    const actual = "urn:sha256:" + createHash("sha256").update(canonical(body)).digest("hex");
    if (record.profile !== "alv-testlab-research-record-v1" || record.classification !== "public-synthetic-only" || actual !== evidenceCommitment
        || JSON.stringify(record.sourcePins) !== JSON.stringify(testlabRegistry.sourcePins)
        || record.computationalCost.networkRequests !== 0 || record.computationalCost.modelCalls !== 0 || record.computationalCost.paidServices !== 0
        || JSON.stringify(record).match(/"(?:privateKey|private_key|pkcs8|password|secretValue)"\s*:/iu)) throw new Error(`TestLab record integrity/boundary failed for ${item.file}`);
}
console.log(`Verified ${catalogue.modules.length} public research entries, ${testlabRegistry.experiments.length} TestLab experiments, ${recordsIndex.records.length} retained records and experiment ${experiment.id} (${experiment.commitment}).`);
