export const hiveOrganisationProfile = "alv-hive-organisation-v0.1-experimental";

function check(ok, message) { if (!ok) throw new Error(message); }

function acyclic(edges, label) {
    const graph = new Map();
    for (const [from, to] of edges) graph.set(from, [...(graph.get(from) ?? []), to]);
    const active = new Set(), done = new Set();
    function visit(node) {
        check(!active.has(node), `${label} graph contains a cycle.`);
        if (done.has(node)) return;
        active.add(node);
        for (const child of graph.get(node) ?? []) visit(child);
        active.delete(node); done.add(node);
    }
    for (const node of graph.keys()) visit(node);
}

/** Structural/graph validation only. This does not verify signatures or grant authority. */
export function validateHiveOrganisation(value) {
    check(value?.profile === hiveOrganisationProfile && value.version === 1 && typeof value.hiveId === "string", "Unsupported Hive organisation profile.");
    check(value.identity && ["genesis-gateway-id-v0.1", "external-identity-reference-v0.1"].includes(value.identity.profile)
        && typeof value.identity.reference === "string" && value.identity.reference.length > 0, "Hive identity reference is malformed.");
    check(Array.isArray(value.genomes) && new Set(value.genomes).size === value.genomes.length
        && value.genomes.every(id => /^urn:sha256:[0-9a-f]{64}$/.test(id)), "Hive Genome references are malformed.");
    check(Array.isArray(value.members) && Array.isArray(value.relationships), "Hive member and relationship lists are required.");
    const members = new Set([value.hiveId]);
    for (const member of value.members) {
        check(member && typeof member.identity === "string" && member.identity && Array.isArray(member.roles)
            && new Set(member.roles).size === member.roles.length && member.roles.every(role => typeof role === "string" && role.length > 0), "Malformed Hive member.");
        check(!members.has(member.identity), "Duplicate Hive member identity.");
        members.add(member.identity);
    }
    const execution = [], parents = [];
    for (const relation of value.relationships) {
        check(relation && ["parent-organisation", "affiliation", "cooperation", "execution-dependency"].includes(relation.kind)
            && members.has(relation.from) && members.has(relation.to) && relation.from !== relation.to, "Malformed or out-of-scope Hive relationship.");
        if (relation.kind === "execution-dependency") execution.push([relation.from, relation.to]);
        if (relation.kind === "parent-organisation") parents.push([relation.from, relation.to]);
    }
    acyclic(execution, "Hive execution dependency");
    acyclic(parents, "Hive organisational parentage");
    check(value.provenance && typeof value.provenance.source === "string" && typeof value.provenance.version === "string"
        && Number.isFinite(Date.parse(value.provenance.createdAt)), "Hive provenance is required.");
    return { valid: true, profile: hiveOrganisationProfile, authorityGranted: false, chainRequired: false };
}
