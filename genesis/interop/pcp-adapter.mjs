import { canonical } from "../profile.mjs";

export const pcpAdapterProfile = "alv-pcp-adapter-v0.1";
export const pcpPinnedCommit = "cc84982fb57c9a8f4d3a90a023fde10747a2662b";
const pcpPurpose = /^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)+$/u;
const pcpIdentity = /^urn:pcp:(principal|agent|device):[A-Za-z0-9._~-]+$/u;
const pcpGrantId = /^urn:pcp:grant:[A-Za-z0-9._~-]+$/u;

function requireThat(value, message) { if (!value) throw new Error(message); }
function isRecord(value) { return !!value && typeof value === "object" && !Array.isArray(value); }
function clone(value) { return JSON.parse(JSON.stringify(value)); }
function validGateway(value) { return typeof value === "string" && /^urn:sha256:[0-9a-f]{64}$/u.test(value); }
function validMappedIdentity(value) {
    return isRecord(value) && pcpIdentity.test(value.id) && value.kind === value.id.slice("urn:pcp:".length).split(":")[0];
}
function validBudgets(value) {
    return Array.isArray(value) && value.length > 0 && value.every(item => isRecord(item)
        && ["usd_micros", "api_calls", "model_tokens", "milliseconds", "actions"].includes(item.unit)
        && Number.isSafeInteger(item.limit) && item.limit > 0);
}
function validGrantShape(grant) {
    return isRecord(grant) && grant.spec_version === "pcp/0.1" && grant.type === "pcp_grant"
        && pcpGrantId.test(grant.id) && /^urn:pcp:family:[A-Za-z0-9._~-]+$/u.test(grant.family_id)
        && pcpIdentity.test(grant.issuer_id) && pcpIdentity.test(grant.subject_id)
        && grant.subject_kind === grant.subject_id.slice("urn:pcp:".length).split(":")[0]
        && pcpPurpose.test(grant.purpose) && typeof grant.audience === "string" && grant.audience.length >= 3
        && isRecord(grant.scope) && Array.isArray(grant.scope.actions) && grant.scope.actions.length > 0
        && grant.scope.actions.every(action => typeof action === "string" && pcpPurpose.test(action))
        && Array.isArray(grant.scope.resources) && grant.scope.resources.length > 0
        && grant.scope.resources.every(resource => typeof resource === "string" && resource.length >= 3 && resource.length <= 512)
        && typeof grant.issued_at === "string" && (grant.not_before === null || typeof grant.not_before === "string")
        && typeof grant.expires_at === "string" && /^urn:pcp:revocation:[A-Za-z0-9._~-]+$/u.test(grant.revocation_id)
        && (grant.parent_grant_id === null || pcpGrantId.test(grant.parent_grant_id))
        && typeof grant.allow_subdelegation === "boolean" && isRecord(grant.signature)
        && grant.signature.alg === "Ed25519" && /^urn:pcp:key:[A-Za-z0-9._~-]+$/u.test(grant.signature.key_id)
        && /^[A-Za-z0-9_-]{86}$/u.test(grant.signature.value);
}

/**
 * Build a PCP-native signed grant using an explicitly supplied PCP identity
 * mapping, PCP budget mapper, signer, and verifier. No Genesis P-256 key is used.
 */
export async function exportSettingsAsPcpGrant(settings, {
    verifySettings, mapGatewayToPcp, mapPurpose, mapBudget, mapParentGrant, signNativeGrant, verifyNativeGrant
} = {}) {
    requireThat(settings?.profile === "alv-advanced-settings-v0.1" && settings.claims
        && typeof settings.commitment === "string", "Verified Advanced Settings are required.");
    for (const [name, callback] of Object.entries({ verifySettings, mapGatewayToPcp, mapPurpose, mapBudget, signNativeGrant, verifyNativeGrant }))
        requireThat(typeof callback === "function", "Explicit PCP adapter callback required: " + name + ".");
    requireThat(await verifySettings(settings) === true, "Advanced Settings must verify before PCP conversion.");
    const claims = settings.claims;
    const issuer = await mapGatewayToPcp(claims.issuerGateway);
    const subject = await mapGatewayToPcp(claims.subjectGateway);
    requireThat(validGateway(claims.issuerGateway) && validGateway(claims.subjectGateway)
        && claims.issuerGateway !== claims.subjectGateway && validMappedIdentity(issuer) && validMappedIdentity(subject),
    "Explicit PCP issuer and subject identities are required.");
    const purpose = await mapPurpose(claims.purpose);
    requireThat(typeof purpose === "string" && pcpPurpose.test(purpose), "A PCP purpose-code mapping is required.");
    const budgets = await mapBudget(claims.budget);
    requireThat(validBudgets(budgets), "Explicit PCP budget-unit mapping is required.");
    const parentGrantId = claims.parentCommitment === null ? null : await mapParentGrant?.(claims.parentCommitment);
    requireThat(claims.parentCommitment === null || pcpGrantId.test(parentGrantId),
        "A delegated Settings record requires a corresponding PCP parent grant mapping.");
    const bytes = new TextEncoder().encode(canonical(claims));
    const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), b => b.toString(16).padStart(2, "0")).join("");
    const suffix = digest.slice(0, 40);
    const unsignedGrant = {
        spec_version: "pcp/0.1", type: "pcp_grant",
        id: "urn:pcp:grant:alv-" + suffix,
        family_id: "urn:pcp:family:alv-" + digest.slice(0, 32),
        issuer_id: issuer.id, subject_id: subject.id, subject_kind: subject.kind,
        purpose, audience: claims.audience,
        scope: { actions: [...claims.scope.actions], resources: [...claims.scope.resources] },
        budget: clone(budgets), issued_at: claims.issuedAt, not_before: claims.issuedAt,
        expires_at: claims.expiresAt,
        revocation_id: "urn:pcp:revocation:alv-" + suffix,
        parent_grant_id: parentGrantId,
        allow_subdelegation: claims.delegationDepth > 0
    };
    const signature = await signNativeGrant(clone(unsignedGrant));
    const grant = { ...unsignedGrant, signature };
    requireThat(validGrantShape(grant), "PCP signer returned a malformed native grant signature or claim set.");
    requireThat(await verifyNativeGrant(clone(grant)) === true,
        "Pinned PCP verifier rejected the exported native grant.");
    return {
        profile: pcpAdapterProfile, direction: "settings-to-pcp-native-grant",
        upstreamCommit: pcpPinnedCommit, sourceSettingsCommitment: settings.commitment,
        payload: grant, verification: { status: "verified-by-injected-pcp-verifier" },
        unsupported: ["Alvearium delegationDepth is not a numeric PCP depth; parent grant topology must be mapped explicitly",
            "Advanced Settings context ceilings and human approval are not represented by PCP grant fields"]
    };
}

/** Import and verify a native PCP grant, returning a local proposal only. */
export async function importPcpGrantAsSettingsProposal(envelope, {
    verifyNativeGrant, mapPcpIdentityToGateway, mapPurpose, mapBudget
} = {}) {
    const wrapped = envelope?.profile === pcpAdapterProfile;
    const grant = wrapped ? envelope.payload : envelope;
    requireThat((!wrapped || (envelope.direction === "settings-to-pcp-native-grant" && envelope.upstreamCommit === pcpPinnedCommit))
        && validGrantShape(grant), "Malformed or unsupported PCP native grant.");
    for (const [name, callback] of Object.entries({ verifyNativeGrant, mapPcpIdentityToGateway, mapPurpose, mapBudget }))
        requireThat(typeof callback === "function", "Explicit PCP adapter callback required: " + name + ".");
    requireThat(await verifyNativeGrant(clone(grant)) === true,
        "Pinned PCP verifier rejected the imported grant.");
    const issuerGateway = await mapPcpIdentityToGateway({ id: grant.issuer_id, kind: grant.issuer_id.slice("urn:pcp:".length).split(":")[0] });
    const subjectGateway = await mapPcpIdentityToGateway({ id: grant.subject_id, kind: grant.subject_kind });
    requireThat(validGateway(issuerGateway) && validGateway(subjectGateway) && issuerGateway !== subjectGateway,
        "Explicit distinct Genesis identity mappings are required.");
    const purpose = await mapPurpose(grant.purpose);
    const budget = await mapBudget(clone(grant.budget));
    requireThat(typeof purpose === "string" && purpose.length > 0 && isRecord(budget)
        && ["invocations", "contextBytes", "receiptRecords"].every(key => Number.isSafeInteger(budget[key]) && budget[key] >= 0),
    "PCP purpose and budget require explicit reversible local mappings.");
    return {
        profile: "alv-authority-import-proposal-v0.1",
        status: "verified-pcp-source-needs-local-genesis-root-countersignature",
        source: { protocol: "pcp/0.1", commit: pcpPinnedCommit, nativeGrant: clone(grant),
            adapterSourceCommitment: wrapped ? envelope.sourceSettingsCommitment : null },
        proposedSettings: {
            issuerGateway, subjectGateway, purpose, audience: grant.audience,
            scope: clone(grant.scope), budget, context: { public: false, syntheticPrivate: false, secret: false },
            delegationDepth: grant.allow_subdelegation ? 1 : 0, approvalRequired: true,
            issuedAt: grant.issued_at, expiresAt: grant.expires_at, parentPcpGrantId: grant.parent_grant_id
        },
        requiredNextStep: "Human review and a separate local Genesis-root signature via issueAdvancedSettings"
    };
}
