export const legatusAdapterProfile = "alv-legatus-adapter-v0.1";
export const legatusPinnedCommit = "5991f154e9ef7dc44e33e76df51094e4aee908a8";
export const legatusNativeMoves = Object.freeze(["delegate", "handoff", "approve", "fail", "retry", "cancel", "resume"]);
const moves = new Set(legatusNativeMoves);
const principalId = /^urn:pcp:principal:[A-Za-z0-9._~-]{1,220}$/u;
const legatusId = /^[A-Za-z0-9._~-]{1,256}$/u;

function requireThat(condition, message) { if (!condition) throw new Error(message); }
function validNativeEnvelope(value) {
    return !!value && typeof value === "object" && !Array.isArray(value)
        && value.legatus === 0 && typeof value.id === "string" && legatusId.test(value.id)
        && typeof value.thread === "string" && legatusId.test(value.thread) && moves.has(value.type)
        && Array.isArray(value.parents) && value.parents.length <= 32
        && value.parents.every(parent => typeof parent === "string" && legatusId.test(parent))
        && value.clock && Number.isSafeInteger(value.clock.seq) && value.clock.seq > 0
        && Number.isSafeInteger(value.clock.now) && value.clock.now >= 0
        && typeof value.signer === "string" && principalId.test(value.signer)
        && value.payload && typeof value.payload === "object" && !Array.isArray(value.payload)
        && typeof value.sig === "string" && value.sig.length > 0 && value.sig.length <= 4096;
}

/** Construct a native Legatus envelope only through the native PCP-backed signer. */
export async function exportCoordinationIntent(intent, { mapGatewayToPcpPrincipal, buildNativeEnvelope, verifyNativeEnvelope } = {}) {
    requireThat(intent && moves.has(intent.type) && typeof intent.thread === "string" && legatusId.test(intent.thread)
        && Array.isArray(intent.parents) && intent.parents.length <= 32 && intent.payload
        && typeof intent.payload === "object" && !Array.isArray(intent.payload), "Malformed Legatus coordination intent.");
    for (const [key, callback] of Object.entries({ mapGatewayToPcpPrincipal, buildNativeEnvelope, verifyNativeEnvelope }))
        requireThat(typeof callback === "function", "Explicit Legatus adapter callback required: " + key + ".");
    const signer = await mapGatewayToPcpPrincipal(intent.signerGateway);
    requireThat(principalId.test(signer), "Legatus signer must map to a PCP principal identity.");
    const envelope = await buildNativeEnvelope({ ...structuredClone(intent), signer });
    requireThat(validNativeEnvelope(envelope) && envelope.signer === signer,
        "Native Legatus builder returned an invalid envelope or changed signer identity.");
    requireThat(await verifyNativeEnvelope(structuredClone(envelope)) === true,
        "Pinned Legatus/PCP verifier rejected the native envelope.");
    return {
        profile: legatusAdapterProfile, direction: "intent-to-native-legatus-envelope",
        upstreamCommit: legatusPinnedCommit, payload: structuredClone(envelope),
        source: { gatewaySigner: intent.signerGateway },
        trustBoundary: "Legatus signature authenticates a PCP principal; it does not replace the referenced PCP grant"
    };
}

/** Verify native coordination and retain it as an observation, never as a grant. */
export async function importLegatusEnvelope(envelope, { validateNativeEnvelope, verifyNativeEnvelope, mapPcpPrincipalToGateway } = {}) {
    for (const [key, callback] of Object.entries({ validateNativeEnvelope, verifyNativeEnvelope, mapPcpPrincipalToGateway }))
        requireThat(typeof callback === "function", "Explicit Legatus adapter callback required: " + key + ".");
    requireThat(validNativeEnvelope(envelope) && await validateNativeEnvelope(structuredClone(envelope)) === true,
        "Pinned Legatus schema validator rejected the envelope.");
    requireThat(await verifyNativeEnvelope(structuredClone(envelope)) === true,
        "Pinned Legatus/PCP verifier rejected the envelope.");
    const gateway = await mapPcpPrincipalToGateway(envelope.signer);
    requireThat(typeof gateway === "string" && /^urn:sha256:[0-9a-f]{64}$/u.test(gateway),
        "Legatus signer requires an explicit Genesis identity mapping.");
    return {
        profile: "alv-coordination-observation-v0.1", status: "verified-coordination-only",
        source: { protocol: "legatus/0.1", commit: legatusPinnedCommit, nativeEnvelope: structuredClone(envelope) },
        signerGateway: gateway, authorityGranted: false,
        requiredAuthorityCheck: "Resolve and verify the referenced native PCP grant separately before any future guarded execution"
    };
}
