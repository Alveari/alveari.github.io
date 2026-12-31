import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createGateway, verifyBundle } from "../genesis/profile.mjs";
import { createRecursiveQueenBeeFamily, proposeRecursiveQueenBeePlan, validateRecursiveQueenBeePlan } from "../genesis/queen-bee.mjs";

const schema = JSON.parse(await readFile(new URL("../genesis/gateway-manifest.schema.json", import.meta.url)));

test("recursive Queen Bee creates a capped three-generation independent family with verified lineage", async () => {
    const root = await createGateway("Recursive queen", schema);
    const plan = proposeRecursiveQueenBeePlan({ queen: root.bundle.chain.at(-1).manifest.id,
        label: "Synthetic cluster", generations: 3, offspringPerHive: 2 });
    assert.equal(validateRecursiveQueenBeePlan(plan), true);
    const family = await createRecursiveQueenBeeFamily(root, plan, schema);
    assert.equal(family.length, 14);
    assert.equal(new Set(family.map(member => member.hive.bundle.chain.at(-1).manifest.id)).size, 14);
    assert.deepEqual([...new Set(family.map(member => member.generation))].sort(), [1, 2, 3]);
    for (const member of family) {
        await verifyBundle(member.hive.bundle, schema);
        assert.equal(member.hive.bundle.chain.length, member.generation + 1);
        assert.equal(member.hive.bundle.chain.at(-1).manifest.lineage[0].gateway, member.parentGateway);
        assert.ok(member.cooperatesWith.length >= 1);
        assert.deepEqual(member.executionDependencies, []);
    }
    const siblingPair = family.filter(member => member.generation === 1);
    assert.ok(siblingPair[0].cooperatesWith.includes(siblingPair[1].hive.bundle.chain.at(-1).manifest.id));
    assert.ok(siblingPair[1].cooperatesWith.includes(siblingPair[0].hive.bundle.chain.at(-1).manifest.id));
});

test("recursive family plans reject excessive size, invalid references and dependency cycles", async () => {
    const root = await createGateway("Plan guard root", schema);
    const rootId = root.bundle.chain.at(-1).manifest.id;
    assert.throws(() => proposeRecursiveQueenBeePlan({ queen: rootId, generations: 4 }), /depth must be from one to three/);
    assert.throws(() => proposeRecursiveQueenBeePlan({ queen: rootId, offspringPerHive: 4 }), /branching must be from one to three/);
    const plan = proposeRecursiveQueenBeePlan({ queen: rootId, generations: 2, offspringPerHive: 2 });
    plan.children[0].executionDependencies = [plan.children[1].draftId];
    plan.children[1].executionDependencies = [plan.children[0].draftId];
    assert.throws(() => validateRecursiveQueenBeePlan(plan), /dependency graph contains a cycle/);
    const outside = proposeRecursiveQueenBeePlan({ queen: rootId, generations: 1, offspringPerHive: 1 });
    outside.children[0].cooperatesWith.push("missing-offspring");
    assert.throws(() => validateRecursiveQueenBeePlan(outside), /outside the planned family/);
});
