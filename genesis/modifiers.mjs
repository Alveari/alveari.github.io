const presets = Object.freeze({
    "independent-agent": { scope: "authority-ceiling", constraints: { maxDelegationDepth: 1, approvalRequired: true } },
    "research-laboratory": { scope: "organisational", constraints: { separationOfDuties: true, evidenceRequired: true } },
    cooperative: { scope: "governance", constraints: { consentMode: "quorum", memberExit: true } },
    enterprise: { scope: "governance", constraints: { separationOfDuties: true, approvalRequired: true } },
    dao: { scope: "governance", constraints: { consentMode: "quorum", publicDecisionRecord: true } },
    custom: { scope: "organisational", constraints: { reviewRequired: true } }
});

export const governancePresetNames = Object.freeze(Object.keys(presets));

/** Produce declarative Genome policy data only; it is not a compliance certification. */
export function governanceModifier(preset, { id = `alv:${preset}`, source = "urn:alvearium:modifier-library", version = "0.1", effectiveAt = new Date().toISOString(), eligiblePrincipals = [], threshold = 1, extension = null } = {}) {
    if (!Object.hasOwn(presets, preset)) throw new Error("Unknown governance preset.");
    if (!Array.isArray(eligiblePrincipals) || new Set(eligiblePrincipals).size !== eligiblePrincipals.length
        || !Number.isInteger(threshold) || threshold < 1 || threshold > Math.max(eligiblePrincipals.length, 1)) throw new Error("Invalid governance consent configuration.");
    const base = structuredClone(presets[preset]);
    const policies = [{ id, ...base, consent: { mode: "designated-stewards", threshold, eligiblePrincipals: [...eligiblePrincipals] },
        provenance: { source, version, effectiveAt } }];
    if (extension !== null) {
        if (!extension || typeof extension.id !== "string" || typeof extension.source !== "string" || typeof extension.version !== "string"
            || !Number.isFinite(Date.parse(extension.effectiveAt)) || extension.mandatory !== true
            || !extension.policy || typeof extension.policy !== "object") throw new Error("Policy extension requires explicit mandatory applicability and provenance.");
        policies.push({ ...structuredClone(extension.policy), id: extension.id,
            provenance: { source: extension.source, version: extension.version, effectiveAt: extension.effectiveAt } });
    }
    return { profile: "alv-governance-modifier-v0.1", preset, policies, certification: false };
}

/** Merge authority ceilings monotonically. Conflicting mandatory values fail closed. */
export function composeAuthorityModifiers(modifiers) {
    if (!Array.isArray(modifiers) || modifiers.length === 0) throw new Error("At least one governance modifier is required.");
    const ceilings = modifiers.flatMap(item => item?.policies ?? []).filter(policy => policy.scope === "authority-ceiling");
    const actions = ceilings.flatMap(policy => policy.constraints.allowedActions ?? []);
    const resources = ceilings.flatMap(policy => policy.constraints.allowedResources ?? []);
    const depths = ceilings.map(policy => policy.constraints.maxDelegationDepth).filter(Number.isInteger);
    if (ceilings.some(policy => policy.constraints.mandatoryConflict === true)) throw new Error("Mandatory policy conflict; fail closed.");
    return {
        allowedActions: actions.length ? [...new Set(actions)].filter(action => ceilings.every(policy => !policy.constraints.allowedActions || policy.constraints.allowedActions.includes(action))) : undefined,
        allowedResources: resources.length ? [...new Set(resources)].filter(resource => ceilings.every(policy => !policy.constraints.allowedResources || policy.constraints.allowedResources.includes(resource))) : undefined,
        maxDelegationDepth: depths.length ? Math.min(...depths) : undefined,
        approvalRequired: ceilings.some(policy => policy.constraints.approvalRequired === true)
    };
}
