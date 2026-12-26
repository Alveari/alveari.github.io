import { createGateway, verifyBundle } from "./profile.mjs";

export const queenRoles = Object.freeze([
    "navigator", "memory-curator", "verification-steward", "context-steward", "coordination-steward"
]);
const maxOffspring = 3;

function requireThat(condition, message) { if (!condition) throw new Error(message); }

export function proposeQueenBeePlan({ queen, label, offspringCount = 3 }) {
    requireThat(typeof queen === "string" && /^urn:sha256:[0-9a-f]{64}$/.test(queen), "Select an existing Hive as the Queen Bee root.");
    requireThat(Number.isInteger(offspringCount) && offspringCount >= 1 && offspringCount <= maxOffspring,
        "Synthetic family size must be from one to three offspring.");
    const base = typeof label === "string" && label.trim() ? label.trim().slice(0, 120) : "Hive";
    return {
        profile: "alv-queen-bee-plan-v0.1", mode: "synthetic-local-preview", queen,
        offspring: Array.from({ length: offspringCount }, (_, index) => ({
            draftId: `offspring-${index + 1}`, displayName: `${base} ${index + 1}`,
            role: queenRoles[index % queenRoles.length], cooperatesWith: [queen], executionDependencies: []
        }))
    };
}

export function validateQueenBeePlan(plan) {
    requireThat(plan?.profile === "alv-queen-bee-plan-v0.1" && plan.mode === "synthetic-local-preview"
        && typeof plan.queen === "string" && Array.isArray(plan.offspring)
        && plan.offspring.length >= 1 && plan.offspring.length <= maxOffspring,
    "Malformed or unbounded Queen Bee plan.");
    const ids = new Set([plan.queen]);
    const names = new Set();
    for (const child of plan.offspring) {
        requireThat(child && typeof child.draftId === "string" && !ids.has(child.draftId), "Duplicate offspring identity reference.");
        ids.add(child.draftId);
        requireThat(typeof child.displayName === "string" && child.displayName.trim().length > 0
            && [...child.displayName].length <= 200 && !names.has(child.displayName.trim().toLowerCase()), "Offspring names must be unique and bounded.");
        names.add(child.displayName.trim().toLowerCase());
        requireThat(queenRoles.includes(child.role), "Unknown specialist role.");
        requireThat(Array.isArray(child.cooperatesWith) && new Set(child.cooperatesWith).size === child.cooperatesWith.length,
            "Cooperation links must be unique.");
        requireThat(Array.isArray(child.executionDependencies) && new Set(child.executionDependencies).size === child.executionDependencies.length,
            "Execution dependencies must be unique.");
    }
    const graph = new Map(plan.offspring.map(child => [child.draftId, child.executionDependencies]));
    for (const child of plan.offspring) {
        for (const target of child.cooperatesWith) {
            requireThat(ids.has(target) && target !== child.draftId, "Cooperation link points outside this plan or back to itself.");
        }
        for (const target of child.executionDependencies) {
            requireThat(ids.has(target) && target !== plan.queen && target !== child.draftId,
                "Execution dependency points outside this plan, to its root, or back to itself.");
        }
    }
    const visiting = new Set(), visited = new Set();
    function visit(id) {
        if (visiting.has(id)) throw new Error("Queen Bee execution dependency graph contains a cycle.");
        if (visited.has(id) || id === plan.queen) return;
        visiting.add(id);
        for (const next of graph.get(id) ?? []) visit(next);
        visiting.delete(id); visited.add(id);
    }
    for (const child of plan.offspring) visit(child.draftId);
    return true;
}

export async function createQueenBeeFamily(queenHive, plan, schema) {
    validateQueenBeePlan(plan);
    const queenId = queenHive.bundle.chain.at(-1).manifest.id;
    requireThat(plan.queen === queenId, "Queen Bee plan root does not match the selected Hive.");
    requireThat(queenHive.bundle.chain.length < 32, "Genesis maximum lineage depth reached.");
    const results = [];
    for (const offspring of plan.offspring) {
        const hive = await createGateway(offspring.displayName, schema, queenHive);
        await verifyBundle(hive.bundle, schema);
        results.push({ draftId: offspring.draftId, hive, role: offspring.role });
    }
    requireThat(new Set(results.map(({ hive }) => hive.bundle.chain.at(-1).manifest.id)).size === results.length,
        "Independent offspring identities collided.");
    const actualIds = new Map(results.map(item => [item.draftId, item.hive.bundle.chain.at(-1).manifest.id]));
    return results.map(item => ({
        hive: item.hive, role: item.role,
        cooperatesWith: plan.offspring.find(child => child.draftId === item.draftId).cooperatesWith
            .map(id => id === queenId ? queenId : actualIds.get(id)),
        executionDependencies: plan.offspring.find(child => child.draftId === item.draftId).executionDependencies
            .map(id => actualIds.get(id))
    }));
}
