export const capabilityLibraryProfile = "alv-capability-library-v0.1";

export const capabilityLibrary = Object.freeze([
    { id: "knowledge.read", resource: "urn:alvearium:memory:project", action: "read", tags: ["memory", "knowledge"] },
    { id: "knowledge.write", resource: "urn:alvearium:memory:project", action: "write", tags: ["memory", "knowledge"] },
    { id: "knowledge.approve-record", resource: "urn:alvearium:memory:decision", action: "record-approval", tags: ["memory", "governance"] },
    { id: "coordination.handoff", resource: "urn:alvearium:waggle:coordination", action: "handoff", tags: ["coordination", "waggle"] },
    { id: "coordination.resume", resource: "urn:alvearium:waggle:coordination", action: "resume", tags: ["coordination", "waggle"] },
    { id: "evidence.verify", resource: "urn:alvearium:evidence:commitment", action: "verify", tags: ["evidence", "integrity"] },
    { id: "genesis.lineage.inspect", resource: "urn:alvearium:genesis:lineage", action: "inspect", tags: ["genesis", "identity"] }
]);

export function searchCapabilities(query, extensions = []) {
    if (!Array.isArray(extensions)) throw new Error("Capability extensions must be a list.");
    const all = [...capabilityLibrary, ...extensions];
    if (all.some(item => !item || typeof item.id !== "string" || typeof item.resource !== "string" || typeof item.action !== "string"))
        throw new Error("Capability library entries need id, resource, and action strings.");
    const q = String(query ?? "").trim().toLowerCase();
    return all.filter(item => !q || [item.id, item.resource, item.action, ...(item.tags ?? [])].join(" ").toLowerCase().includes(q));
}

export function appendCapability(scopeText, identifier) {
    if (typeof identifier !== "string" || !identifier.trim() || /[\r\n]/u.test(identifier)) throw new Error("Capability identifiers must be one nonempty line.");
    const values = String(scopeText ?? "").split(/\r?\n/u).map(x => x.trim()).filter(Boolean);
    if (!values.includes(identifier.trim())) values.push(identifier.trim());
    return values.join("\n");
}
