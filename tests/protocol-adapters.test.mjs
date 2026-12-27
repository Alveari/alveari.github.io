import test from "node:test";
import assert from "node:assert/strict";
import { exportSettingsAsPcpGrant, importPcpGrantAsSettingsProposal } from "../genesis/interop/pcp-adapter.mjs";
import { exportProposalAsContextRequest, importContextBundleAsDisclosure } from "../genesis/interop/context-layer-adapter.mjs";
import { exportCoordinationIntent, importLegatusEnvelope } from "../genesis/interop/legatus-adapter.mjs";

const root = "urn:sha256:" + "1".repeat(64);
const child = "urn:sha256:" + "2".repeat(64);

test("PCP adapter preserves the Ed25519 boundary and requires explicit reversible mappings", async () => {
    const settings = {
        profile: "alv-advanced-settings-v0.1", commitment: "urn:sha256:" + "a".repeat(64),
        claims: { issuerGateway: root, subjectGateway: child, purpose: "Summarize status",
            audience: "offline-adapter-tests", scope: { actions: ["read-status"], resources: ["synthetic://status"] },
            budget: { invocations: 3, contextBytes: 256, receiptRecords: 2 },
            context: { public: true, syntheticPrivate: false, secret: false },
            issuedAt: "2026-12-28T00:00:00.000Z", expiresAt: "2026-12-28T00:15:00.000Z",
            parentCommitment: null, delegationDepth: 0 }
    };
    const pcpIdentities = new Map([[root, { id: "urn:pcp:principal:root", kind: "principal" }],
        [child, { id: "urn:pcp:agent:child", kind: "agent" }]]);
    let nativeSignerCalled = false;
    const verifyNativeGrant = grant => grant.signature?.alg === "Ed25519" && grant.spec_version === "pcp/0.1";
    const exported = await exportSettingsAsPcpGrant(settings, {
        verifySettings: async value => value.commitment === settings.commitment,
        mapGatewayToPcp: async id => pcpIdentities.get(id),
        mapPurpose: async () => "summarize.status",
        mapBudget: async () => [{ unit: "api_calls", limit: 3 }],
        signNativeGrant: async unsigned => {
            nativeSignerCalled = true;
            assert.equal("signature" in unsigned, false);
            return { alg: "Ed25519", key_id: "urn:pcp:key:synthetic", value: "A".repeat(86) };
        }, verifyNativeGrant
    });
    assert.equal(nativeSignerCalled, true);
    assert.equal(exported.verification.status, "verified-by-injected-pcp-verifier");
    assert.equal(exported.payload.signature.alg, "Ed25519");
    assert.equal(exported.payload.issuer_id, "urn:pcp:principal:root");
    const imported = await importPcpGrantAsSettingsProposal(exported, {
        verifyNativeGrant,
        mapPcpIdentityToGateway: async identity => identity.kind === "principal" ? root : child,
        mapPurpose: async code => code === "summarize.status" ? "Summarize status" : null,
        mapBudget: async () => ({ invocations: 3, contextBytes: 0, receiptRecords: 0 })
    });
    assert.equal(imported.status, "verified-pcp-source-needs-local-genesis-root-countersignature");
    assert.equal(imported.proposedSettings.context.secret, false);
    assert.match(imported.requiredNextStep, /Human review/);
    await assert.rejects(exportSettingsAsPcpGrant(settings, { verifySettings: async () => false }), /callback required/);
    await assert.rejects(exportSettingsAsPcpGrant(settings, {
        verifySettings: async () => true, mapGatewayToPcp: async id => pcpIdentities.get(id),
        mapPurpose: async () => "summarize.status", mapBudget: async () => [{ unit: "api_calls", limit: 1 }],
        signNativeGrant: async () => ({ alg: "Ed25519", key_id: "urn:pcp:key:synthetic", value: "bad" }),
        verifyNativeGrant: async () => true
    }), /malformed native grant signature/);
    await assert.rejects(importPcpGrantAsSettingsProposal(exported, {
        verifyNativeGrant: async () => false, mapPcpIdentityToGateway: async () => root,
        mapPurpose: async () => "purpose", mapBudget: async () => ({ invocations: 1, contextBytes: 0, receiptRecords: 0 })
    }), /verifier rejected/);
});

test("Context Layer adapter exports requests without context payload and imports only digest commitments", async () => {
    const proposal = { profile: "alv-proposed-action-v0.1", id: "synthetic-action-1", actorGateway: child,
        action: "summarize", resource: "synthetic://record", purpose: "Summarize a synthetic record",
        audience: "local-review", contexts: [] };
    const request = await exportProposalAsContextRequest(proposal, {
        mapGateway: async (_id, role) => role === "requester"
            ? { principal: "synthetic:requester", authenticated_by: "offline-fixture", client_instance: "synthetic:client" }
            : role + ":synthetic-principal",
        mapPurposeCode: async () => "summarize.material", mapTaskKind: async () => "summarize",
        mapSelector: async () => "record.synthetic", mapAction: async () => "summarize",
        validateNativeRequest: async value => value.spec_version === "context-layer/0.2-draft" && value.context === undefined,
        now: Date.parse("2026-12-28T00:00:00.000Z")
    });
    assert.equal(request.payload.recipient.onward_disclosure, "forbidden");
    assert.deepEqual(request.payload.receipt_requirement, { level: "decision", required: true });
    assert.equal(request.payload.expires_at, "2026-12-28T00:15:00.000Z");
    const bundle = { id: "urn:cl:bundle:fixture", context: [{ claim: "private synthetic sentence", predicate: "record.synthetic",
        value: "Synthetic only", confidence: 1, provenance_handles: ["fixture.one"] }] };
    const disclosure = await importContextBundleAsDisclosure(bundle, {
        validateNativeBundle: async value => Array.isArray(value.context),
        verifyNativeBundle: async () => true,
        classifyContext: async () => "synthetic-private"
    });
    assert.equal(disclosure.payloadRetained, false);
    assert.equal(disclosure.items[0].disclosed, false);
    assert.ok(!JSON.stringify(disclosure).includes("private synthetic sentence"));
    assert.match(disclosure.items[0].digest, /^urn:sha256:[0-9a-f]{64}$/u);
    await assert.rejects(importContextBundleAsDisclosure(bundle, {
        validateNativeBundle: async () => false, verifyNativeBundle: async () => true, classifyContext: async () => "public"
    }), /schema validator rejected/);
    await assert.rejects(importContextBundleAsDisclosure(bundle, {
        validateNativeBundle: async () => true, verifyNativeBundle: async () => false, classifyContext: async () => "public"
    }), /native verifier rejected/);
    await assert.rejects(importContextBundleAsDisclosure(bundle, {
        validateNativeBundle: async () => true, verifyNativeBundle: async () => true, classifyContext: async () => "unknown"
    }), /classification is required/);
});

test("Legatus adapter keeps coordination separate from PCP authority", async () => {
    const intent = { thread: "thread-1", type: "handoff", parents: [], clock: { seq: 1, now: 1 },
        signerGateway: root, payload: { target: "synthetic-review" } };
    const native = { legatus: 0, id: "envelope-1", thread: intent.thread, type: intent.type, parents: [],
        clock: intent.clock, signer: "urn:pcp:principal:root", payload: intent.payload, sig: "synthetic-native-proof" };
    const exported = await exportCoordinationIntent(intent, {
        mapGatewayToPcpPrincipal: async () => native.signer,
        buildNativeEnvelope: async fields => ({ ...native, signer: fields.signer }),
        verifyNativeEnvelope: async () => true
    });
    assert.match(exported.trustBoundary, /does not replace the referenced PCP grant/);
    const imported = await importLegatusEnvelope(native, {
        validateNativeEnvelope: async () => true, verifyNativeEnvelope: async () => true,
        mapPcpPrincipalToGateway: async () => root
    });
    assert.equal(imported.authorityGranted, false);
    assert.equal(imported.status, "verified-coordination-only");
    await assert.rejects(importLegatusEnvelope(native, {
        validateNativeEnvelope: async () => false, verifyNativeEnvelope: async () => true,
        mapPcpPrincipalToGateway: async () => root
    }), /schema validator rejected/);
    await assert.rejects(importLegatusEnvelope(native, {
        validateNativeEnvelope: async () => true, verifyNativeEnvelope: async () => false,
        mapPcpPrincipalToGateway: async () => root
    }), /verifier rejected/);
});
