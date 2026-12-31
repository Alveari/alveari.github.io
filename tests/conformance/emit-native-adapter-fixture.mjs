import { exportSettingsAsPcpGrant } from "../../genesis/interop/pcp-adapter.mjs";
import { exportProposalAsContextRequest } from "../../genesis/interop/context-layer-adapter.mjs";
import { exportCoordinationIntent } from "../../genesis/interop/legatus-adapter.mjs";

const gateway = "urn:sha256:" + "1".repeat(64);
const target = "urn:sha256:" + "2".repeat(64);
const clock = Date.parse("2026-12-28T00:00:00.000Z");
const kind = process.argv[2];

let fixture;
if (kind === "pcp") {
    const settings = { profile: "alv-advanced-settings-v0.1", commitment: "urn:sha256:" + "a".repeat(64),
        claims: { issuerGateway: gateway, subjectGateway: target, purpose: "Review synthetic status",
            audience: "offline-conformance", scope: { actions: ["read-status"], resources: ["synthetic://status"] },
            budget: { invocations: 2, contextBytes: 128, receiptRecords: 1 },
            context: { public: true, syntheticPrivate: false, secret: false },
            issuedAt: new Date(clock).toISOString(), expiresAt: new Date(clock + 600_000).toISOString(),
            parentCommitment: null, delegationDepth: 0 }
    };
    const result = await exportSettingsAsPcpGrant(settings, {
        verifySettings: async () => true,
        mapGatewayToPcp: async id => id === gateway
            ? { id: "urn:pcp:principal:fixture-root", kind: "principal" }
            : { id: "urn:pcp:agent:fixture-subject", kind: "agent" },
        mapPurpose: async () => "review.synthetic_status",
        mapBudget: async () => [{ unit: "api_calls", limit: 2 }],
        signNativeGrant: async () => ({ alg: "Ed25519", key_id: "urn:pcp:key:synthetic", value: "A".repeat(86) }),
        verifyNativeGrant: async () => true
    });
    fixture = result.payload;
} else if (kind === "context-layer") {
    const proposal = { profile: "alv-proposed-action-v0.1", id: "synthetic-context-check", actorGateway: gateway,
        action: "summarize", resource: "synthetic://status", purpose: "Summarize synthetic status",
        audience: "offline-conformance", contexts: [] };
    const result = await exportProposalAsContextRequest(proposal, {
        mapGateway: async (_id, role) => role === "requester"
            ? { principal: "synthetic:requester", authenticated_by: "fixture-only", client_instance: "synthetic:browser" }
            : `synthetic:${role}`,
        mapPurposeCode: async () => "summarize.material", mapTaskKind: async () => "summarize",
        mapSelector: async () => "status.synthetic", mapAction: async () => "summarize",
        validateNativeRequest: async () => true, now: clock
    });
    fixture = result.payload;
} else if (kind === "legatus") {
    const intent = { thread: "synthetic-thread", type: "handoff", parents: [],
        clock: { seq: 1, now: clock }, signerGateway: gateway,
        payload: { to: "urn:pcp:principal:fixture-target" } };
    const result = await exportCoordinationIntent(intent, {
        mapGatewayToPcpPrincipal: async () => "urn:pcp:principal:fixture-root",
        buildNativeEnvelope: async fields => ({ legatus: 0, id: "synthetic-envelope", thread: fields.thread,
            type: fields.type, parents: fields.parents, clock: fields.clock, signer: fields.signer,
            payload: fields.payload, sig: "synthetic-fixture-signature" }),
        verifyNativeEnvelope: async () => true
    });
    fixture = result.payload;
} else {
    process.stderr.write("Select pcp, context-layer, or legatus.\n");
    process.exitCode = 2;
}
if (fixture) process.stdout.write(JSON.stringify(fixture) + "\n");
