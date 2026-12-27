import { canonical } from "../profile.mjs";

export const contextLayerAdapterProfile = "alv-context-layer-adapter-v0.1";
export const contextLayerPinnedCommit = "fdb374535bfeb44d8bb610a3dfea71cd00b27f9c";
const purposeCodes = new Set(["draft.response", "summarize.material", "retrieve.context", "plan.task",
    "execute.approved_action", "discover.minimum_reveal", "propose.memory_update"]);

function requireThat(condition, message) { if (!condition) throw new Error(message); }
function record(value) { return !!value && typeof value === "object" && !Array.isArray(value); }
function name(value) { return typeof value === "string" && /^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$/u.test(value); }
async function digest(value) {
    const bytes = new TextEncoder().encode(canonical(value));
    return "sha256:" + Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), b => b.toString(16).padStart(2, "0")).join("");
}

/** Map a data-only proposal to a Context Layer request; no context is disclosed. */
export async function exportProposalAsContextRequest(proposal, {
    mapGateway, mapPurposeCode, mapTaskKind, mapSelector, mapAction, validateNativeRequest, now = Date.now()
} = {}) {
    requireThat(proposal?.profile === "alv-proposed-action-v0.1" && proposal.actorGateway,
        "A Genesis proposed action is required.");
    for (const [key, callback] of Object.entries({ mapGateway, mapPurposeCode, mapTaskKind, mapSelector, mapAction, validateNativeRequest }))
        requireThat(typeof callback === "function", "Explicit Context Layer adapter callback required: " + key + ".");
    const issuer = await mapGateway(proposal.actorGateway, "issuer");
    const subjectRef = await mapGateway(proposal.actorGateway, "subject");
    const recipient = await mapGateway(proposal.actorGateway, "recipient");
    const requester = await mapGateway(proposal.actorGateway, "requester");
    requireThat(typeof issuer === "string" && typeof subjectRef === "string" && typeof recipient === "string"
        && record(requester) && typeof requester.principal === "string" && typeof requester.authenticated_by === "string"
        && typeof requester.client_instance === "string", "Explicit Context Layer identity mapping is required.");
    const purposeCode = await mapPurposeCode(proposal.purpose);
    const taskKind = await mapTaskKind(proposal.action);
    const selector = await mapSelector(proposal.resource);
    const action = await mapAction(proposal.action);
    requireThat(purposeCodes.has(purposeCode) || /^x\.[a-z0-9]+(?:[._-][a-z0-9]+)*(?:\.[a-z0-9]+(?:[._-][a-z0-9]+)*)+$/u.test(purposeCode),
        "Unsupported Context Layer purpose code.");
    requireThat(name(taskKind) && name(selector) && name(action), "Context Layer action or selector mapping is invalid.");
    requireThat(Number.isFinite(now), "A deterministic adapter clock is required.");
    const issuedAt = new Date(now).toISOString();
    const request = {
        spec_version: "context-layer/0.2-draft", type: "context_request",
        id: "urn:cl:request:alv-" + proposal.id.replace(/[^A-Za-z0-9._~-]/gu, "-").slice(0, 100),
        created_at: issuedAt, issuer: { id: issuer }, subject_ref: subjectRef,
        requester, recipient: { principal: recipient, onward_disclosure: "forbidden" },
        purpose_code: purposeCode, purpose: proposal.purpose,
        task: { kind: taskKind, user_visible: true },
        selectors: [{ predicate: selector }], requested_actions: [action],
        retention: { mode: "ephemeral", max_seconds: 900 },
        receipt_requirement: { level: "decision", required: true },
        expires_at: new Date(now + 900_000).toISOString()
    };
    requireThat(await validateNativeRequest(structuredClone(request)) === true,
        "Pinned Context Layer schema validator rejected the request.");
    return {
        profile: contextLayerAdapterProfile, direction: "proposal-to-context-request",
        upstreamCommit: contextLayerPinnedCommit, payload: request,
        provenance: { proposalId: proposal.id, proposalProfile: proposal.profile },
        verification: { status: "validated-by-injected-context-layer-validator", noContextPayloadIncluded: true }
    };
}

/** Verify a native Context Layer bundle and reduce it to a digest-only local record. */
export async function importContextBundleAsDisclosure(bundle, { validateNativeBundle, verifyNativeBundle, classifyContext } = {}) {
    for (const [key, callback] of Object.entries({ validateNativeBundle, verifyNativeBundle, classifyContext }))
        requireThat(typeof callback === "function", "Explicit Context Layer adapter callback required: " + key + ".");
    requireThat(record(bundle) && await validateNativeBundle(structuredClone(bundle)) === true,
        "Pinned Context Layer schema validator rejected the bundle.");
    requireThat(await verifyNativeBundle(structuredClone(bundle)) === true,
        "Context Layer native verifier rejected the bundle.");
    requireThat(Array.isArray(bundle.context) && bundle.context.length > 0, "Context Layer bundle context must be a nonempty claims array.");
    const classification = await classifyContext(structuredClone(bundle));
    requireThat(["public", "synthetic-private", "secret"].includes(classification), "Context classification is required.");
    const commitment = await digest(bundle.context);
    return {
        profile: "alv-context-disclosure-v0.1",
        source: { protocol: "context-layer/0.2-draft.1", commit: contextLayerPinnedCommit,
            bundleId: bundle.id ?? null, nativeIntegrity: record(bundle.integrity) ? structuredClone(bundle.integrity) : null,
            sourceCommitment: await digest(bundle) },
        items: [{ digest: "urn:" + commitment, classification, disclosed: false }],
        contextBytes: new TextEncoder().encode(canonical(bundle.context)).length,
        payloadRetained: false,
        verification: { status: "verified-by-injected-context-layer-verifier" }
    };
}
