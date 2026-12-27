import { verifyBundle } from "./profile.mjs";
import { verifyAdvancedSettingsChain } from "./settings.mjs";

export const memoryWorkshopProfile = "alv-memory-workshop-synthetic-v0.1";
const visibility = new Set(["public", "internal", "confidential"]);
const readable = (record, roles) => record.visibility === "public" || (record.visibility === "internal" && roles.includes("project-member")) || (record.visibility === "confidential" && roles.includes("confidential-reader"));
const encoder = new TextEncoder();
const canonical = value => {
    if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
    if (value && typeof value === "object") return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonical(value[key])}`).join(",")}}`;
    return JSON.stringify(value);
};

export function syntheticMemoryRecords() {
    return [
        { id:"m-state", project:"orchard-demo", kind:"project_state", visibility:"internal", title:"Synthetic workshop state", body:"Identity and local validation are available; no agent execution is enabled.", reviewAfter:"2099-01-01", epistemicStatus:"verified_fact", provenance:"fixture:workshop-v1", commitment:"demo-state-1" },
        { id:"m-decision", project:"orchard-demo", kind:"decision", visibility:"public", title:"Keep authority separate from lineage", body:"The demo stores an architectural decision, not a permission.", reviewAfter:"2099-01-01", epistemicStatus:"assertion", provenance:"fixture:workshop-v1", commitment:"demo-decision-1" },
        { id:"m-approval", project:"orchard-demo", kind:"approval", visibility:"internal", title:"Synthetic review approval record", body:"This record is documentation only and cannot authorize an action.", reviewAfter:"2099-01-01", epistemicStatus:"observation", provenance:"fixture:workshop-v1", commitment:"demo-approval-1" },
        { id:"m-checkpoint", project:"orchard-demo", kind:"task_checkpoint", visibility:"internal", title:"Workshop checkpoint", body:"Completed: local display. Next: human review.", reviewAfter:"2099-01-01", epistemicStatus:"assertion", provenance:"fixture:workshop-v1", commitment:"demo-checkpoint-1" },
        { id:"m-handover", project:"orchard-demo", kind:"agent_handover", visibility:"confidential", title:"Synthetic confidential handover", body:"Only the confidential-curator role can view this synthetic text.", reviewAfter:"2099-01-01", epistemicStatus:"interpretation", provenance:"fixture:workshop-v1", commitment:"demo-handover-1" },
        { id:"m-research", project:"orchard-demo", kind:"note", visibility:"public", title:"Research note on verification", body:"Evidence references remain opaque until a verifier validates them.", reviewAfter:"2000-01-01", epistemicStatus:"assertion", provenance:"fixture:workshop-v1", commitment:"demo-research-1" }
    ];
}

export function memoryRoleSet(principal, role) {
    const base = { codex:["public-reader","project-member"], hermes:["public-reader","project-member"], reviewer:["public-reader","project-member"], "confidential-curator":["public-reader","project-member","confidential-reader"] };
    const allowed = new Set(base[principal] ?? []);
    if (["memory-writer","decision-writer","memory-approver","confidential-reader","confidential-writer"].includes(role)) allowed.add(role);
    if (role === "confidential-writer") allowed.add("confidential-reader");
    return [...allowed];
}

export async function appendSyntheticMemoryRecord(records, { principal, role, visibility="internal", kind="note", title, body, reviewAfter="2099-01-01" }) {
    if (!visibilitySet(visibility) || !["project_state","decision","approval","task_checkpoint","agent_handover","note"].includes(kind)) throw new Error("Unsupported synthetic record kind or visibility.");
    const permitted = visibility === "confidential" ? role === "confidential-writer" && kind === "note" : kind === "approval" ? role === "memory-approver" : kind === "decision" ? role === "decision-writer" : role === "memory-writer";
    if (visibility === "confidential" && role !== "confidential-writer") throw new Error("Confidential collection writes require the confidential-writer role.");
    if (!permitted) throw new Error(`Role ${role} cannot write a ${kind} record.`);
    if (typeof title !== "string" || !title.trim() || typeof body !== "string" || !body.trim()) throw new Error("Record title and summary are required.");
    const commitment = "urn:sha256:" + Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(`${principal}\n${kind}\n${visibility}\n${title}\n${body}`))), b=>b.toString(16).padStart(2,"0")).join("");
    if (records.some(record => record.commitment === commitment)) return { duplicate:true, commitment };
    const record={ id:`m-${crypto.randomUUID()}`, project:"orchard-demo", kind, visibility, title:title.trim(), body:body.trim(), reviewAfter, epistemicStatus:"assertion", provenance:"fixture:interactive-synthetic-entry", commitment };
    records.push(record); return { duplicate:false, record };
}
function visibilitySet(value) { return ["public","internal","confidential"].includes(value); }

export function retrieveMemory(records, { query="", principal="codex", role="project-member", budget=4000, now=Date.now(), includeStale=false, retentionPolicy="review" } = {}) {
    if (!Number.isInteger(budget) || budget < 500 || budget > 5000) throw new Error("Context budget must be 500–5000 estimated tokens.");
    const roles = memoryRoleSet(principal, role), terms = String(query).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    const matches = records.filter(record => readable(record, roles) && (!terms.length || terms.some(term => `${record.title} ${record.body} ${record.kind}`.toLowerCase().includes(term))))
        .sort((a,b) => a.kind === "project_state" ? -1 : b.kind === "project_state" ? 1 : a.title.localeCompare(b.title));
    let used = 0; const selected = [];
    for (const record of matches) { const stale=Date.parse(record.reviewAfter) <= now; if(stale && !includeStale) continue; const tokens = Math.ceil(encoder.encode(record.title + record.body).length / 4); if (used + tokens <= budget) { selected.push({...record,stale,retentionDisposition:stale?(retentionPolicy==="archive"?"archive-candidate":retentionPolicy==="retain"?"retained-for-steward-review":"review-due"):"current"}); used += tokens; } }
    return { profile:memoryWorkshopProfile, principal, visibilityBoundary:["public","internal","confidential"], budgetEstimate:budget, tokensEstimate:used, staleOmitted:records.filter(x => Date.parse(x.reviewAfter) <= now).length, retentionPolicy, records:selected };
}

export async function exportMemoryCollection(records, options = {}) {
    const result = retrieveMemory(records, options);
    const value = { profile:memoryWorkshopProfile, exportedAt:new Date().toISOString(), project:"orchard-demo", records:result.records };
    value.commitment = "urn:sha256:" + Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(canonical(value)))), b=>b.toString(16).padStart(2,"0")).join("");
    return value;
}

export async function verifyMemoryCollection(bundle) {
    if (bundle?.profile !== memoryWorkshopProfile || !Array.isArray(bundle.records) || !/^urn:sha256:[0-9a-f]{64}$/.test(bundle.commitment)) throw new Error("Malformed synthetic memory export.");
    const { commitment, ...value } = bundle;
    const expected = "urn:sha256:" + Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(canonical(value)))), b=>b.toString(16).padStart(2,"0")).join("");
    if (expected !== commitment) throw new Error("Synthetic memory export integrity mismatch.");
    return { valid:true, records:bundle.records.length, commitment };
}

export async function verifyMemoryPrincipalBinding({ principal, hive, settingsRecord, trustedRoot, schema, resolveParent, humanAttested=false, now=Date.now(), revoked=new Set() }) {
    if(!humanAttested) throw new Error("A person must attest the local mapping between a memory principal label and this Hive.");
    if(typeof principal!=="string"||!principal.trim()||!hive?.bundle||!settingsRecord?.settings) throw new Error("A principal label, Genesis package, and signed settings record are required.");
    const verified=await verifyBundle(hive.bundle,schema), gateway=verified.record.manifest.id;
    const authority=await verifyAdvancedSettingsChain(settingsRecord.settings,settingsRecord.issuerHive,{schema,trustedRoot,subjectHive:settingsRecord.subjectHive,now,revoked,resolveParent});
    if(authority.claims.subjectGateway!==gateway) throw new Error("Signed authority subject does not match the selected Genesis identity.");
    if(!authority.claims.scope.resources.some(value=>value.includes("memory"))||!authority.claims.scope.actions.some(value=>["read","write"].includes(value))) throw new Error("Signed settings do not include a scoped memory resource and read/write action.");
    return { profile:"alv-memory-principal-binding-preview-v0.1", principal:principal.trim(), gateway, genesisManifestCommitment:verified.record.digest,
        authorityCommitment:authority.commitment, verification:"Genesis package and signed settings verified", mapping:"human-attested-local-label",
        processIdentityAuthenticated:false, roleAuthorityGranted:false };
}
