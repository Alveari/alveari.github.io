export const familyPlanProfile = "alv-lazy-family-plan-v0.1";
export const genesisLineageMaximum = 32;
export const familyPopulationMaximum = 1_000_000;

function requireThat(ok, message) { if (!ok) throw new Error(message); }

export function countFamilyNodes(generations, branching, existingDepth = 0) {
    requireThat(Number.isInteger(existingDepth) && existingDepth >= 0 && existingDepth < genesisLineageMaximum,
        "The selected Hive has reached the Genesis lineage boundary.");
    requireThat(Number.isInteger(generations) && generations >= 1 && generations <= genesisLineageMaximum - existingDepth - 1,
        `Identity lineage cannot exceed the Genesis ${genesisLineageMaximum}-generation profile.`);
    requireThat(Number.isInteger(branching) && branching >= 1 && branching <= 8, "Branching must be from one to eight offspring per Hive.");
    let total = 0, level = 1;
    for (let depth = 1; depth <= generations; depth++) {
        level *= branching;
        total += level;
        requireThat(Number.isSafeInteger(total) && total <= familyPopulationMaximum,
            `Planned population exceeds the safe ${familyPopulationMaximum}-Hive inspection ceiling.`);
    }
    return total;
}

export function inspectFamilyWindow({ generations, branching, offset = 0, limit = 12, root = "root", existingDepth = 0 }) {
    const total = countFamilyNodes(generations, branching, existingDepth);
    requireThat(Number.isInteger(offset) && offset >= 0 && offset <= total, "Inspection offset is outside the planned family.");
    requireThat(Number.isInteger(limit) && limit >= 1 && limit <= 100, "Inspection window must be from one to one hundred nodes.");
    const out = [];
    let first = 0, levelCount = 1;
    for (let depth = 1; depth <= generations && out.length < limit; depth++) {
        const previousCount = levelCount;
        levelCount *= branching;
        const end = first + levelCount;
        const from = Math.max(offset, first), to = Math.min(total, end, offset + limit);
        for (let global = from; global < to; global++) {
            const local = global - first;
            const parentIndex = Math.floor(local / branching);
            const parent = depth === 1 ? root : `family-${first - previousCount + parentIndex}`;
            out.push({ index: global, id: `family-${global}`, parent, generation: depth, childOrdinal: local % branching + 1,
                displayName: `Hive ${global + 1}`, materialized: false });
        }
        first = end;
    }
    return { profile: familyPlanProfile, total, offset, limit, more: offset + out.length < total, nodes: out };
}

export function validateFamilyBoundary({ identityDepth, delegationDepth, approvalThreshold, branching, resourceCeiling, currentDepth = 0 }) {
    requireThat(Number.isInteger(currentDepth)&&currentDepth>=0&&currentDepth<32&&Number.isInteger(identityDepth) && identityDepth >= currentDepth + 1 && identityDepth <= 32,
        "Identity lineage depth exceeds the Genesis 32-generation boundary.");
    requireThat(Number.isInteger(delegationDepth) && delegationDepth >= 0 && delegationDepth <= 8,
        "Delegation depth must be independently bounded from zero to eight.");
    requireThat(Number.isInteger(approvalThreshold) && approvalThreshold >= 1 && approvalThreshold <= 100,
        "Approval threshold must be from one to one hundred.");
    requireThat(Number.isInteger(branching) && branching >= 1 && branching <= 8, "Offspring branching must be from one to eight.");
    requireThat(Number.isSafeInteger(resourceCeiling) && resourceCeiling >= 0, "Computational resource ceilings must be explicit nonnegative integers.");
    return true;
}
