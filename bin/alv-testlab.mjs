#!/usr/bin/env node
import { handleTestLabRequest } from "../testlab/adapter.mjs";
import { saveResearchRecord } from "../testlab/sdk.mjs";
import { readFile } from "node:fs/promises";
import { parseFile } from "../genesis/profile.mjs";

const usage = "Usage: alv-testlab list | run EXPERIMENT [--preset NAME] [--generations N] [--branching N] [--save NAME.json] | sweep EXPERIMENT --generations 1,2,3 [--branching 1,2] [--preset NAME,...] | run-definition FILE.json | reset --confirm-disposable";

function parse(argv) {
    if (argv.length === 1 && argv[0] === "list") return { profile: "alv-testlab-request-v1", version: 1, operation: "list" };
    if (argv.length === 2 && argv[0] === "reset" && argv[1] === "--confirm-disposable") return { profile: "alv-testlab-request-v1", version: 1, operation: "reset", confirmation: "erase-disposable-testlab" };
    if (argv.length === 2 && argv[0] === "run-definition") return { profile: "alv-testlab-request-v1", version: 1, operation: "run-definition", definitionFile: argv[1] };
    const [command, experimentId, ...rest] = argv;
    if (!["run", "sweep"].includes(command) || !experimentId) throw new Error(usage);
    const values = new Map();
    for (let i = 0; i < rest.length; i++) {
        const flag = rest[i];
        if (!["--preset", "--generations", "--branching", "--save"].includes(flag) || values.has(flag) || rest[i + 1] === undefined) throw new Error(usage);
        values.set(flag, rest[++i]);
    }
    const number = flag => {
        if (!values.has(flag)) return undefined;
        const raw = values.get(flag);
        if (!/^\d+$/u.test(raw)) throw new Error(`${flag} expects a positive integer.`);
        return Number(raw);
    };
    const preset = values.get("--preset");
    if (command === "run") {
        const generations = number("--generations"), branching = number("--branching");
        const options = { ...(preset ? { preset } : {}), ...(generations !== undefined ? { generations } : {}), ...(branching !== undefined ? { branching } : {}) };
        return { profile: "alv-testlab-request-v1", version: 1, operation: "run", experimentId, options, ...(values.has("--save") ? { saveAs: values.get("--save") } : {}) };
    }
    const list = (flag, cast = x => x) => values.has(flag) ? values.get(flag).split(",").map(cast) : undefined;
    const sweep = { ...(list("--generations", Number) ? { generations: list("--generations", Number) } : {}), ...(list("--branching", Number) ? { branching: list("--branching", Number) } : {}), ...(list("--preset") ? { preset: list("--preset") } : {}) };
    if (!Object.keys(sweep).length || values.has("--save")) throw new Error(usage);
    return { profile: "alv-testlab-request-v1", version: 1, operation: "sweep", experimentId, options: preset ? { preset } : {}, sweep };
}

try {
    const request = parse(process.argv.slice(2));
    if (request.definitionFile) {
        const raw = await readFile(request.definitionFile);
        if (raw.byteLength > 64 * 1024) throw new Error("Composite definition exceeds 64 KiB.");
        const { definitionFile, ...wireRequest } = request;
        const result = await handleTestLabRequest({ ...wireRequest, definition: parseFile(raw.toString("utf8")) });
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
        if (result.result.outcome === "failed") process.exitCode = 1;
    } else if (request.saveAs) {
        const { saveAs, ...wireRequest } = request;
        const result = await handleTestLabRequest(wireRequest);
        const saved = await saveResearchRecord(result.result, request.saveAs);
        process.stdout.write(`${JSON.stringify({ ...result, saved }, null, 2)}\n`);
        if (result.result.outcome === "failed") process.exitCode = 1;
    } else {
        const result = await handleTestLabRequest(request);
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
        if (result.result?.outcome === "failed" || result.result?.runs?.some(run => run.outcome === "failed")) process.exitCode = 1;
    }
} catch (error) {
    process.stderr.write(`${JSON.stringify({ error: String(error?.message ?? error), profile: "alv-testlab-error-v1" })}\n`);
    process.exitCode = 1;
}
