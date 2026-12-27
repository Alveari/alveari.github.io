#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { parseFile } from "../genesis/profile.mjs";
import { verifyDecisionReceipt } from "../genesis/authority-engine.mjs";

function usage() {
    return "Usage: node bin/alv-authority.mjs verify-receipt --schema FILE --root-package FILE --trust-anchor FILE --receipt FILE";
}

async function json(path) {
    return parseFile(await readFile(path, "utf8"));
}

async function main(args) {
    if (args[0] !== "verify-receipt") throw new Error(usage());
    const options = new Map();
    for (let index = 1; index < args.length; index += 2) {
        const name = args[index], value = args[index + 1];
        if (!name?.startsWith("--") || !value || options.has(name)) throw new Error(usage());
        options.set(name, value);
    }
    const names = ["--schema", "--root-package", "--trust-anchor", "--receipt"];
    if (options.size !== names.length || names.some(name => !options.has(name))) throw new Error(usage());
    const [schema, bundle, trustedRoot, receipt] = await Promise.all(names.map(name => json(options.get(name))));
    const result = await verifyDecisionReceipt(receipt, { bundle }, trustedRoot, schema);
    process.stdout.write(JSON.stringify({ valid: true, ...result, commitment: receipt.commitment }) + "\n");
}

main(process.argv.slice(2)).catch(error => {
    process.stderr.write(String(error?.message ?? error) + "\n");
    process.exitCode = 1;
});
