import { canonical } from "../profile.mjs";

const encoder = new TextEncoder();
export const adapterProfile = "alv-interop-adapter-envelope-v0.1";
const pins = Object.freeze({
    "aaa": "79dc09a76ba5f2f934e0a3df174cfccf1fbc56ed",
    "pcp": "cc84982fb57c9a8f4d3a90a023fde10747a2662b",
    "context-layer": "fdb374535bfeb44d8bb610a3dfea71cd00b27f9c",
    "legatus": "5991f154e9ef7dc44e33e76df51094e4aee908a8"
});

function requireThat(condition, message) { if (!condition) throw new Error(message); }
function clone(value) { return JSON.parse(JSON.stringify(value)); }

async function hash(value) {
    const bytes = await crypto.subtle.digest("SHA-256", encoder.encode(canonical(value)));
    return "urn:sha256:" + Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, "0")).join("");
}

/** Import any upstream JSON record without changing its signature or trust status. */
export async function importProtocolRecord(protocol, version, record) {
    requireThat(Object.hasOwn(pins, protocol), "Unsupported upstream protocol.");
    requireThat(record && typeof record === "object" && !Array.isArray(record), "Protocol record must be a JSON object.");
    requireThat(typeof version === "string" && version.length > 0, "Protocol version is required.");
    const payload = clone(record);
    return {
        profile: adapterProfile,
        direction: "inbound-preserved",
        protocol,
        protocolVersion: version,
        upstreamCommit: pins[protocol],
        payload,
        sourceSignature: payload.signature ?? payload.authentication ?? null,
        verification: { status: "unverified" },
        commitment: await hash({ protocol, version, payload })
    };
}

/** Mark evidence verified only by invoking an explicitly supplied local verifier. */
export async function verifyProtocolRecord(envelope, verifierId, verify) {
    requireThat(typeof verifierId === "string" && verifierId.trim() && typeof verify === "function",
        "A named local upstream verifier is required.");
    requireThat(envelope?.profile === adapterProfile, "Unsupported adapter envelope.");
    const result = await verify(clone(envelope.payload));
    requireThat(result === true || result?.valid === true, "The upstream verifier rejected this record.");
    return { ...envelope, verification: { status: "verified-by-upstream-adapter", verifier: verifierId } };
}

/** Export the exact upstream JSON record; signatures and claims are never translated. */
export async function exportProtocolRecord(envelope, expectedProtocol, expectedVersion) {
    requireThat(envelope?.profile === adapterProfile && envelope.direction === "inbound-preserved"
        && envelope.protocol === expectedProtocol && envelope.protocolVersion === expectedVersion
        && envelope.upstreamCommit === pins[expectedProtocol], "Adapter envelope protocol or version mismatch.");
    const expected = await hash({ protocol: envelope.protocol, version: envelope.protocolVersion, payload: envelope.payload });
    requireThat(expected === envelope.commitment, "Imported protocol record commitment mismatch.");
    requireThat(canonical(envelope.sourceSignature) === canonical(envelope.payload.signature ?? envelope.payload.authentication ?? null),
        "Imported signature material changed.");
    return clone(envelope.payload);
}

/** Project local settings into PCP concepts without claiming a valid PCP grant. */
export function advancedSettingsToPcpProposal(settings) {
    requireThat(settings?.profile === "alv-advanced-settings-v0.1" && settings.claims, "Advanced Settings are required.");
    const c = settings.claims;
    return {
        profile: "alv-pcp-grant-proposal-v0.1",
        status: "projection-only-not-a-valid-pcp-grant",
        sourceCommitment: settings.commitment,
        pcpSpecVersion: "pcp/0.1",
        fieldProjection: {
            issuerGateway: c.issuerGateway, subjectGateway: c.subjectGateway,
            purpose: c.purpose, audience: c.audience,
            resources: [...c.scope.resources], actions: [...c.scope.actions],
            issuedAt: c.issuedAt, expiresAt: c.expiresAt,
            parentSettingsCommitment: c.parentCommitment,
            proposedSubdelegationDepth: c.delegationDepth,
            localBudget: { ...c.budget }, contextCeiling: { ...c.context },
            approvalRequired: c.approvalRequired
        },
        unsupported: [
            "Alvearium gateway URNs are not PCP principal or subject URNs",
            "local budget units do not map one-to-one onto PCP budget units",
            "a PCP grant id and PCP Ed25519 signature are absent"
        ],
        requiredSigner: "PCP Ed25519 authority key"
    };
}

export function protocolBoundary(protocol) {
    requireThat(Object.hasOwn(pins, protocol), "Unsupported upstream protocol.");
    const boundaries = {
        aaa: { role: "discovery", grantsAuthority: false, actionRoot: "none" },
        pcp: { role: "authority", requires: "PCP Ed25519 signature and verifier", interchangeableWithPortalP256: false },
        "context-layer": { role: "context disclosure", grantsActionAuthority: false, requires: "Context Layer profile validation" },
        legatus: { role: "coordination envelope", requires: "Legatus verifier plus its referenced PCP grant", interchangeableWithPortalP256: false }
    };
    return { protocol, upstreamCommit: pins[protocol], ...boundaries[protocol] };
}
