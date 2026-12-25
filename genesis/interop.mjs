import { canonical } from "./profile.mjs";

const encoder = new TextEncoder();
const digestPattern = /^urn:sha256:[0-9a-f]{64}$/;

function requireThat(condition, message) {
    if (!condition) throw new Error(message);
}

export async function digestCanonical(value) {
    const digest = await crypto.subtle.digest("SHA-256", encoder.encode(canonical(value)));
    return "urn:sha256:" + Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

export async function createContextDisclosure({ purpose, audience, items, now }) {
    requireThat(typeof purpose === "string" && purpose.trim() && typeof audience === "string" && audience.trim(),
        "Purpose and audience are required.");
    requireThat(Array.isArray(items) && items.every(item => item && typeof item.value === "string"
        && ["public", "synthetic-private", "secret"].includes(item.classification) && typeof item.disclosed === "boolean"),
    "Only classified synthetic disclosure inputs are accepted.");
    const digestItems = await Promise.all(items.map(async ({ value, classification, disclosed }) => ({
        digest: await digestCanonical({ value }), classification, disclosed
    })));
    const body = { profile: "alv-context-disclosure-v0.1", purpose: purpose.trim(), audience: audience.trim(), items: digestItems, approvalRequired: true };
    return { ...body, commitment: await digestCanonical(body) };
}

export async function createApprovalGate({ request, state = "pending", recordedAt }) {
    requireThat(["pending", "approved-simulated", "rejected-simulated"].includes(state), "Unsupported approval state.");
    const requestCommitment = await digestCanonical(request);
    return {
        profile: "alv-approval-gate-v0.1", requestCommitment, state,
        approverClass: "human-review-required", recordedAt
    };
}

export async function createReproducibilityReceipt({ contractVersion, fixtureSet, input, result, adapterIdentity, recordedAt }) {
    requireThat(["valid", "invalid"].includes(result), "Receipt result must describe local validation only.");
    const body = {
        profile: "alv-reproducibility-receipt-v0.1", contractVersion, fixtureSet,
        inputCommitment: await digestCanonical(input), result, adapterIdentity, recordedAt
    };
    return { ...body, commitment: await digestCanonical(body) };
}

export function validateDiscoveryPair(agents, instructions) {
    requireThat(agents?.schema_version === "0.2.0" && agents.agent_card?.endpoints?.action_root === "none",
        "AAA discovery must advertise action_root: none.");
    requireThat(agents.live === false && Array.isArray(agents.endpoints) && agents.endpoints.length === 0,
        "Discovery must be non-live and contain no action endpoints.");
    requireThat(instructions?.protocol === "AAA/0.2" && instructions.version === "0.2.0"
        && instructions.live === false && instructions.policy?.allow_autonomous_execution === false,
    "AAA instructions must disable autonomous execution.");
    requireThat(instructions.discovery?.actions === "/.well-known/agents.json", "AAA actions discovery pointer mismatch.");
    return true;
}

export function validateContextDisclosure(value) {
    requireThat(value?.profile === "alv-context-disclosure-v0.1" && value.approvalRequired === true
        && typeof value.purpose === "string" && typeof value.audience === "string"
        && Array.isArray(value.items) && value.items.every(item => digestPattern.test(item.digest)
            && ["public", "synthetic-private", "secret"].includes(item.classification) && typeof item.disclosed === "boolean")
        && digestPattern.test(value.commitment), "Invalid context disclosure shell.");
    return true;
}

export function validateApprovalGate(value) {
    requireThat(value?.profile === "alv-approval-gate-v0.1" && digestPattern.test(value.requestCommitment)
        && ["pending", "approved-simulated", "rejected-simulated"].includes(value.state)
        && value.approverClass === "human-review-required" && Number.isFinite(Date.parse(value.recordedAt)),
    "Invalid approval gate shell.");
    return true;
}

export function validateReproducibilityReceipt(value) {
    requireThat(value?.profile === "alv-reproducibility-receipt-v0.1" && typeof value.contractVersion === "string"
        && typeof value.fixtureSet === "string" && digestPattern.test(value.inputCommitment)
        && ["valid", "invalid"].includes(value.result) && typeof value.adapterIdentity === "string"
        && Number.isFinite(Date.parse(value.recordedAt)) && digestPattern.test(value.commitment),
    "Invalid reproducibility receipt shell.");
    return true;
}
