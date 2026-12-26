import test from "node:test";
import assert from "node:assert/strict";
import {
    importProtocolRecord, exportProtocolRecord, verifyProtocolRecord,
    advancedSettingsToPcpProposal, protocolBoundary
} from "../genesis/interop/adapters.mjs";

test("opaque protocol bridge round-trips records and signature bytes without changing trust", async () => {
    for (const [protocol, version, record] of [
        ["aaa", "AAA/0.2", { agent_card: { endpoints: { action_root: "none" } }, endpoints: [] }],
        ["pcp", "pcp/0.1", { type: "pcp_grant", signature: { algorithm: "Ed25519", value: "synthetic-proof" } }],
        ["context-layer", "context-layer/0.2-draft", { type: "context_request", purpose_code: "retrieve.context" }],
        ["legatus", "legatus/0.1", { type: "delegate", sig: "synthetic-proof", payload: { gate: true } }]
    ]) {
        const envelope = await importProtocolRecord(protocol, version, record);
        assert.equal(envelope.verification.status, "unverified");
        assert.deepEqual(await exportProtocolRecord(envelope, protocol, version), record);
        const verified = await verifyProtocolRecord(envelope, `synthetic-${protocol}-verifier`, () => ({ valid: true }));
        assert.equal(verified.verification.status, "verified-by-upstream-adapter");
        assert.equal(envelope.verification.status, "unverified");
        const tampered = structuredClone(envelope);
        tampered.payload.signature = { algorithm: "P-256", value: "replaced" };
        await assert.rejects(exportProtocolRecord(tampered, protocol, version), /commitment mismatch/);
    }
});

test("protocol boundaries keep discovery, context, authority and coordination distinct", () => {
    assert.equal(protocolBoundary("aaa").grantsAuthority, false);
    assert.equal(protocolBoundary("pcp").interchangeableWithPortalP256, false);
    assert.equal(protocolBoundary("context-layer").grantsActionAuthority, false);
    assert.equal(protocolBoundary("legatus").interchangeableWithPortalP256, false);
    assert.throws(() => protocolBoundary("unknown"), /Unsupported upstream protocol/);
});

test("PCP conversion remains a projection until PCP identifiers and Ed25519 signing are supplied", () => {
    const projection = advancedSettingsToPcpProposal({
        profile: "alv-advanced-settings-v0.1", commitment: "urn:sha256:" + "a".repeat(64),
        claims: { issuerGateway: "urn:sha256:" + "b".repeat(64), subjectGateway: "urn:sha256:" + "c".repeat(64),
            purpose: "test", audience: "local", scope: { resources: ["synthetic://status"], actions: ["read"] },
            budget: { invocations: 2, contextBytes: 128, receiptRecords: 1 },
            context: { public: true, syntheticPrivate: false, secret: false }, issuedAt: "2026-12-26T00:00:00.000Z",
            expiresAt: "2026-12-26T00:10:00.000Z", parentCommitment: null, delegationDepth: 1, approvalRequired: true }
    });
    assert.equal(projection.status, "projection-only-not-a-valid-pcp-grant");
    assert.equal(projection.requiredSigner, "PCP Ed25519 authority key");
    assert.equal(projection.fieldProjection.subjectGateway.startsWith("urn:sha256:"), true);
    assert.ok(projection.unsupported.length >= 3);
});
