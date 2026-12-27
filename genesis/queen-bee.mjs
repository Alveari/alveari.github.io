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

export function proposeRecursiveQueenBeePlan({ queen, label, generations = 3, offspringPerHive = 2 } = {}) {
    requireThat(typeof queen === "string" && /^urn:sha256:[0-9a-f]{64}$/.test(queen), "Select an existing Hive as the Queen Bee root.");
    requireThat(Number.isInteger(generations) && generations >= 1 && generations <= 3,
        "Synthetic family generation depth must be from one to three.");
    requireThat(Number.isInteger(offspringPerHive) && offspringPerHive >= 1 && offspringPerHive <= 3,
        "Synthetic family branching must be from one to three offspring per Hive.");
    const base = typeof label === "string" && label.trim() ? label.trim().slice(0, 80) : "Hive";
    let sequence = 0;
    const createChildren = (depth, parentId, prefix) => {
        if (depth === 0) return [];
        const children = Array.from({ length: offspringPerHive }, (_, index) => {
            const draftId = `family-${++sequence}`;
            const displayName = `${base} ${prefix}${index + 1}`;
            return {
                draftId, displayName, role: queenRoles[(sequence - 1) % queenRoles.length],
                cooperatesWith: [parentId], executionDependencies: [],
                children: createChildren(depth - 1, draftId, `${prefix}${index + 1}.`)
            };
        });
        for (let index = 0; index + 1 < children.length; index++) {
            children[index].cooperatesWith.push(children[index + 1].draftId);
            children[index + 1].cooperatesWith.push(children[index].draftId);
        }
        return children;
    };
    const plan = {
        profile: "alv-queen-bee-recursive-plan-v0.1", mode: "synthetic-local-preview", queen,
        maxGenerations: generations, offspringPerHive,
        children: createChildren(generations, queen, "")
    };
    validateRecursiveQueenBeePlan(plan);
    return plan;
}

export function validateRecursiveQueenBeePlan(plan) {
    requireThat(plan?.profile === "alv-queen-bee-recursive-plan-v0.1" && plan.mode === "synthetic-local-preview"
        && /^urn:sha256:[0-9a-f]{64}$/.test(plan.queen)
        && Number.isInteger(plan.maxGenerations) && plan.maxGenerations >= 1 && plan.maxGenerations <= 3
        && Number.isInteger(plan.offspringPerHive) && plan.offspringPerHive >= 1 && plan.offspringPerHive <= 3
        && Array.isArray(plan.children) && plan.children.length >= 1 && plan.children.length <= 3,
    "Malformed or unbounded recursive Queen Bee plan.");
    const nodes = new Map(), objectPath = new WeakSet(), names = new Set();
    let total = 0, observedDepth = 0;
    function visitList(children, depth) {
        requireThat(Array.isArray(children) && children.length <= plan.offspringPerHive,
            "Recursive Queen Bee branching exceeds its plan limit.");
        if (children.length === 0) return;
        requireThat(depth <= plan.maxGenerations && depth <= 3,
            "Recursive Queen Bee depth exceeds its plan limit.");
        observedDepth = Math.max(observedDepth, depth);
        for (const child of children) {
            requireThat(child && typeof child === "object" && !objectPath.has(child), "Recursive Queen Bee plan contains a structural cycle.");
            objectPath.add(child);
            requireThat(typeof child.draftId === "string" && /^[A-Za-z0-9._~-]+$/.test(child.draftId)
                && !nodes.has(child.draftId), "Recursive Queen Bee draft identities must be unique.");
            requireThat(typeof child.displayName === "string" && child.displayName.trim()
                && [...child.displayName].length <= 200 && !names.has(child.displayName.trim().toLowerCase()),
            "Recursive offspring names must be unique and bounded.");
            requireThat(queenRoles.includes(child.role), "Unknown specialist role.");
            requireThat(Array.isArray(child.cooperatesWith) && new Set(child.cooperatesWith).size === child.cooperatesWith.length
                && Array.isArray(child.executionDependencies) && new Set(child.executionDependencies).size === child.executionDependencies.length
                && Array.isArray(child.children),
            "Recursive relationships must be unique arrays.");
            names.add(child.displayName.trim().toLowerCase());
            nodes.set(child.draftId, child);
            total++;
            requireThat(total <= 39, "Recursive Queen Bee plan exceeds the 39-Hive local cap.");
            if (child.children.length) visitList(child.children, depth + 1);
            objectPath.delete(child);
        }
    }
    visitList(plan.children, 1);
    requireThat(observedDepth === plan.maxGenerations, "Recursive Queen Bee plan does not match its declared generation depth.");
    const dependencies = new Map();
    for (const [id, child] of nodes) {
        for (const target of child.cooperatesWith)
            requireThat(target === plan.queen || nodes.has(target), "Cooperation link points outside the planned family.");
        for (const target of child.executionDependencies)
            requireThat(nodes.has(target) && target !== id, "Execution dependency points outside the family or to itself.");
        dependencies.set(id, child.executionDependencies);
    }
    const visiting = new Set(), visited = new Set();
    function visitDependency(id) {
        requireThat(!visiting.has(id), "Recursive Queen Bee execution dependency graph contains a cycle.");
        if (visited.has(id)) return;
        visiting.add(id);
        for (const target of dependencies.get(id) ?? []) visitDependency(target);
        visiting.delete(id); visited.add(id);
    }
    for (const id of nodes.keys()) visitDependency(id);
    return true;
}

export async function createRecursiveQueenBeeFamily(queenHive, plan, schema) {
    validateRecursiveQueenBeePlan(plan);
    const queenId = queenHive.bundle.chain.at(-1).manifest.id;
    requireThat(plan.queen === queenId, "Queen Bee plan root does not match the selected Hive.");
    requireThat(queenHive.bundle.chain.length - 1 + plan.maxGenerations <= 32,
        "Recursive family would exceed the Genesis maximum lineage depth.");
    const created = [];
    const byDraftId = new Map();
    async function spawn(children, parentHive, parentGateway, generation) {
        for (const child of children) {
            const hive = await createGateway(child.displayName, schema, parentHive);
            await verifyBundle(hive.bundle, schema);
            const gateway = hive.bundle.chain.at(-1).manifest.id;
            byDraftId.set(child.draftId, gateway);
            created.push({ draftId: child.draftId, hive, role: child.role, parentGateway, generation });
            await spawn(child.children, hive, gateway, generation + 1);
        }
    }
    await spawn(plan.children, queenHive, queenId, 1);
    requireThat(new Set(created.map(item => item.hive.bundle.chain.at(-1).manifest.id)).size === created.length,
        "Recursive Queen Bee identities collided.");
    const family = created.map(item => {
        const node = [...walk(plan.children)].find(candidate => candidate.draftId === item.draftId);
        return { ...item,
            cooperatesWith: node.cooperatesWith.map(id => id === queenId ? queenId : byDraftId.get(id)),
            executionDependencies: node.executionDependencies.map(id => byDraftId.get(id)) };
    });
    for (const member of family) await verifyBundle(member.hive.bundle, schema);
    return family;
}

function* walk(children) {
    for (const child of children) { yield child; yield* walk(child.children); }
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
