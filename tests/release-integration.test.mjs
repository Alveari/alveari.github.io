import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createGateway, verifyBundle } from "../genesis/profile.mjs";
import { proposeRecursiveQueenBeePlan, createRecursiveQueenBeeFamily } from "../genesis/queen-bee.mjs";
import { createGenome } from "../genesis/genome.mjs";
import { verifyGenomeInheritance, evaluateGenomeAuthority } from "../genesis/genome-authority.mjs";
import { trustRootLocally, issueAdvancedSettings } from "../genesis/settings.mjs";
import { evaluateProposedAction, proposalProfile, verifyDecisionReceipt } from "../genesis/authority-engine.mjs";
import { verifyMemoryPrincipalBinding, syntheticMemoryRecords, retrieveMemory } from "../genesis/memory-workshop.mjs";
import { validateHiveOrganisation } from "../hive/organisation.mjs";
import { exportSettingsAsPcpGrant } from "../genesis/interop/pcp-adapter.mjs";
import { exportProposalAsContextRequest } from "../genesis/interop/context-layer-adapter.mjs";
import { exportCoordinationIntent, importLegatusEnvelope } from "../genesis/interop/legatus-adapter.mjs";

const schema = JSON.parse(await readFile(new URL("../genesis/gateway-manifest.schema.json", import.meta.url)));
const fixed = "2026-12-28T00:00:00.000Z";
const now = Date.parse(fixed);
const bundle = hive => ({ bundle: hive.bundle });

test("integrated Genesis-to-Memory-to-Relay path keeps identity, Genome, context and native protocols separate", async () => {
    const root = await createGateway("Release fixture root", schema);
    const rootId = root.bundle.chain.at(-1).manifest.id;
    const plan = proposeRecursiveQueenBeePlan({ queen: rootId, generations: 1, offspringPerHive: 1 });
    const family = await createRecursiveQueenBeeFamily(root, plan, schema);
    const child = family[0].hive;
    const childId = child.bundle.chain.at(-1).manifest.id;
    assert.equal((await verifyBundle(child.bundle, schema)).record.manifest.id, childId);

    const policy = (id, principal) => ({
        id, scope: "authority-ceiling", constraints: { allowedActions: ["read"], allowedResources: ["memory://project/notes"], maxDelegationDepth: 0 },
        consent: { mode: "founder", threshold: 1, eligiblePrincipals: [principal] },
        provenance: { source: "fixture:release-charter", version: "1", effectiveAt: fixed }
    });
    const rootGenome = await createGenome({ genomeId: "release-fixture", policies: [policy("root-ceiling", rootId)], signers: [root], schema });
    const childGenome = await createGenome({ genomeId: "release-fixture", revision: 2,
        parentCommitments: [rootGenome.commitment], policies: [policy("child-ceiling", childId)], signers: [child], schema });
    const genomeChain = await verifyGenomeInheritance([rootGenome, childGenome], [bundle(root), bundle(child)], schema);
    assert.equal(evaluateGenomeAuthority(genomeChain, { action: "read", resource: "memory://project/notes", delegationDepth: 0, approvalRequired: false }).allowed, true);
    assert.throws(() => evaluateGenomeAuthority(genomeChain, { action: "write", resource: "memory://project/notes", delegationDepth: 0, approvalRequired: false }), /action ceiling denied/);

    const trustedRoot = await trustRootLocally(root, schema, { humanConfirmed: true, acceptedAt: fixed });
    const settings = await issueAdvancedSettings({ issuer: root, subjectHive: child, subjectId: childId, trustedRoot,
        purpose: "Read selected synthetic project notes", audience: "release-fixture",
        scope: { resources: ["memory://project/notes"], actions: ["read"] },
        budget: { invocations: 1, contextBytes: 512, receiptRecords: 1 },
        context: { public: true, syntheticPrivate: false, secret: false }, delegationDepth: 0,
        approvalRequired: false, issuedAt: fixed, expiresAt: "2026-12-28T01:00:00.000Z", schema, now });
    const binding = await verifyMemoryPrincipalBinding({ principal: "synthetic:release-reader", hive: child,
        settingsRecord: { settings, issuerHive: root, subjectHive: child }, trustedRoot, schema, humanAttested: true, now });
    assert.equal(binding.gateway, childId);
    assert.equal(binding.roleAuthorityGranted, false);

    const selected = retrieveMemory(syntheticMemoryRecords(), { principal: "reviewer", role: "project-member", budget: 500, now });
    const memory = selected.records.find(record => record.id === "m-decision");
    assert.ok(memory, "synthetic public memory fixture is available");
    const contextCommitment = "urn:sha256:" + "a".repeat(64);
    const proposal = { profile: proposalProfile, id: "release-read-1", actorGateway: childId,
        action: "read", resource: "memory://project/notes", purpose: "Read selected synthetic project notes",
        audience: "release-fixture", contexts: [{ commitment: contextCommitment, classification: "public", byteLength: 12 }] };
    const authority = { settings, issuerHive: root, subjectHive: child,
        genome: { genomes: genomeChain, signerBundles: [bundle(root), bundle(child)] } };
    const decision = await evaluateProposedAction({ schema, trustedRoot, rootHive: root, subjectHive: child, authority, proposal, now,
        verifyContext: async context => context.commitment === contextCommitment });
    assert.equal(decision.decision, "allow");
    assert.equal((await verifyDecisionReceipt(decision.receipt, root, trustedRoot, schema)).valid, true);

    const organisation = { profile: "alv-hive-organisation-v0.1-experimental", version: 1, hiveId: "hive:release-fixture",
        identity: { profile: "genesis-gateway-id-v0.1", reference: rootId },
        genomes: genomeChain.map(genome => genome.commitment),
        members: [{ identity: rootId, roles: ["steward"] }, { identity: childId, roles: ["reader"] }],
        relationships: [{ kind: "cooperation", from: rootId, to: childId }, { kind: "cooperation", from: childId, to: rootId }],
        adapters: [], provenance: { source: "fixture:release-test", version: "1", createdAt: fixed } };
    assert.equal(validateHiveOrganisation(organisation).authorityGranted, false);

    const pcpIds = new Map([[rootId, { id: "urn:pcp:principal:release-root", kind: "principal" }],
        [childId, { id: "urn:pcp:agent:release-child", kind: "agent" }]]);
    const pcpSettings = await issueAdvancedSettings({ issuer: root, subjectHive: child, subjectId: childId, trustedRoot,
        purpose: "Read selected synthetic project notes", audience: "release-fixture",
        scope: { resources: ["memory://project/notes"], actions: ["read.records"] },
        budget: { invocations: 1, contextBytes: 512, receiptRecords: 1 },
        context: { public: true, syntheticPrivate: false, secret: false }, delegationDepth: 0,
        approvalRequired: false, issuedAt: fixed, expiresAt: "2026-12-28T01:00:00.000Z", schema, now });
    const pcp = await exportSettingsAsPcpGrant(pcpSettings, {
        verifySettings: async value => value.commitment === pcpSettings.commitment,
        mapGatewayToPcp: async id => pcpIds.get(id), mapPurpose: async () => "read.project_notes",
        mapBudget: async () => [{ unit: "actions", limit: 1 }],
        signNativeGrant: async () => ({ alg: "Ed25519", key_id: "urn:pcp:key:synthetic", value: "A".repeat(86) }),
        verifyNativeGrant: async grant => grant.signature?.alg === "Ed25519"
    });
    assert.equal(pcp.payload.signature.alg, "Ed25519");

    const contextRequest = await exportProposalAsContextRequest(proposal, {
        mapGateway: async (_id, role) => role === "requester"
            ? { principal: "synthetic:requester", authenticated_by: "offline-fixture", client_instance: "synthetic:client" }
            : `${role}:release-fixture`,
        mapPurposeCode: async () => "retrieve.context", mapTaskKind: async () => "retrieve",
        mapSelector: async () => "project.note", mapAction: async () => "read",
        validateNativeRequest: async request => request.spec_version === "context-layer/0.2-draft" && request.context === undefined,
        now
    });
    assert.equal(contextRequest.payload.recipient.onward_disclosure, "forbidden");
    assert.equal(JSON.stringify(contextRequest).includes(memory.body), false);

    const intent = { thread: "release-thread", type: "handoff", parents: [], clock: { seq: 1, now }, signerGateway: childId,
        payload: { decisionReceipt: decision.receipt.commitment, pcpGrant: pcp.payload.id, contextRequest: contextRequest.payload.id } };
    const native = { legatus: 0, id: "release-envelope", thread: intent.thread, type: "handoff", parents: [],
        clock: intent.clock, signer: "urn:pcp:principal:release-child", payload: intent.payload, sig: "synthetic-native-signature" };
    const legatus = await exportCoordinationIntent(intent, {
        mapGatewayToPcpPrincipal: async () => native.signer,
        buildNativeEnvelope: async fields => ({ ...native, signer: fields.signer }),
        verifyNativeEnvelope: async envelope => envelope.sig === "synthetic-native-signature"
    });
    const observation = await importLegatusEnvelope(legatus.payload, {
        validateNativeEnvelope: async () => true, verifyNativeEnvelope: async () => true,
        mapPcpPrincipalToGateway: async () => childId
    });
    assert.equal(observation.authorityGranted, false);
    assert.equal(observation.signerGateway, childId);
});
