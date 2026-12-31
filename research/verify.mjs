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
console.log(`Verified ${catalogue.modules.length} public research entries and experiment ${experiment.id} (${experiment.commitment}).`);
