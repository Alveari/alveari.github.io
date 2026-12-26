import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { validatePair } from "../genesis/interop/upstream/aaa/reference/validate-pair.mjs";

const agents = JSON.parse(await readFile(new URL("../.well-known/agents.json", import.meta.url), "utf8"));
const instructions = JSON.parse(await readFile(new URL("../.well-known/ai-instructions.json", import.meta.url), "utf8"));

test("pinned AAA upstream strict-pair validator accepts the site's action-free descriptors", () => {
    assert.deepEqual(validatePair(agents, instructions), { valid: true, errors: [] });
    assert.equal(agents.agent_card.endpoints.action_root, "none");
    assert.deepEqual(agents.endpoints, []);
});
