#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pqcExperimentIds, runPqcExperiment, validateResilienceProfile } from "../testlab/pqc/experiments.mjs";

const [operation, name] = process.argv.slice(2);
const registry = JSON.parse(await readFile(new URL("../testlab/pqc/registry-v1.json", import.meta.url), "utf8"));
if (operation === "list") {
    process.stdout.write(`${JSON.stringify({ profile: registry.profile, experiments: registry.experiments.map(({ id, hypothesis }) => ({ id, hypothesis })) })}\n`);
} else if (operation === "run" && pqcExperimentIds.includes(name)) {
    try {
        const result = await runPqcExperiment(name);
        process.stdout.write(`${JSON.stringify({ result })}\n`);
    } catch (error) {
        process.stderr.write(`${JSON.stringify({ error: String(error.message), experimentId: name })}\n`);
        process.exitCode = 1;
    }
} else if (operation === "profile-check" && process.argv[3]) {
    try {
        const profile = JSON.parse(await readFile(resolve(process.argv[3]), "utf8"));
        process.stdout.write(`${JSON.stringify({ result: validateResilienceProfile(profile) })}\n`);
    } catch (error) {
        process.stderr.write(`${JSON.stringify({ error: String(error.message) })}\n`);
        process.exitCode = 1;
    }
} else {
    process.stderr.write("Usage: alv-pqc-testlab.mjs list | run <experiment-id> | profile-check <json-file>\n");
    process.exitCode = 2;
}
