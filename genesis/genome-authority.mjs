import { verifyGenome } from "./genome.mjs";

const check = (ok, message) => { if (!ok) throw new Error(message); };

/** Verify a supplied, topologically ordered Genome DAG before it can constrain authority. */
export async function verifyGenomeInheritance(genomes, signerBundles, schema, { consentBundles = [], knownExtensions = new Set() } = {}) {
    check(Array.isArray(genomes) && genomes.length > 0 && genomes.length <= 128, "Genome inheritance chain is missing or unbounded.");
    const verified = new Map();
    for (const genome of genomes) {
        check(!verified.has(genome.commitment), "Genome inheritance contains a cycle or duplicate revision.");
        for (const parent of genome.parentCommitments ?? []) check(verified.has(parent), "Genome inheritance parent is missing or out of order.");
        await verifyGenome(genome, signerBundles, schema, { consentBundles, knownExtensions });
        verified.set(genome.commitment, genome);
    }
    return [...verified.values()];
}

/** Apply every signed authority ceiling in the inherited Genome DAG. */
export function evaluateGenomeAuthority(genomes, request) {
    check(Array.isArray(genomes) && genomes.length > 0, "Verified Genome constraints are required.");
    for (const genome of genomes) for (const policy of genome.policies) {
        if (policy.scope !== "authority-ceiling") continue;
        const c = policy.constraints;
        check(c && typeof c === "object" && !Array.isArray(c), "Malformed authority-ceiling policy.");
        const keys = Object.keys(c);
        check(keys.every(key => ["allowedActions", "allowedResources", "maxDelegationDepth", "approvalRequired"].includes(key)),
            "Unknown authority-ceiling field fails closed.");
        check((c.allowedActions === undefined || (Array.isArray(c.allowedActions) && c.allowedActions.every(x => typeof x === "string")))
            && (c.allowedResources === undefined || (Array.isArray(c.allowedResources) && c.allowedResources.every(x => typeof x === "string")))
            && (c.maxDelegationDepth === undefined || Number.isInteger(c.maxDelegationDepth) && c.maxDelegationDepth >= 0 && c.maxDelegationDepth <= 8)
            && (c.approvalRequired === undefined || typeof c.approvalRequired === "boolean"), "Malformed authority-ceiling constraint.");
        check(c.allowedActions === undefined || c.allowedActions.includes(request.action), "Genome action ceiling denied.");
        check(c.allowedResources === undefined || c.allowedResources.includes(request.resource), "Genome resource ceiling denied.");
        check(c.maxDelegationDepth === undefined || request.delegationDepth <= c.maxDelegationDepth, "Genome delegation ceiling denied.");
        check(c.approvalRequired !== true || request.approvalRequired === true, "Genome requires an approval gate.");
    }
    return { allowed: true, genomes: genomes.map(genome => genome.commitment) };
}
