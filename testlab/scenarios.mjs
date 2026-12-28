import { readFile } from "node:fs/promises";
import { createGateway, verifyBundle } from "../genesis/profile.mjs";
import { proposeRecursiveQueenBeePlan, createRecursiveQueenBeeFamily } from "../genesis/queen-bee.mjs";
import { trustRootLocally, issueAdvancedSettings, verifyAdvancedSettingsChain } from "../genesis/settings.mjs";
import { createGenome } from "../genesis/genome.mjs";
import { verifyGenomeInheritance, evaluateGenomeAuthority } from "../genesis/genome-authority.mjs";
import { governanceModifier, composeAuthorityModifiers } from "../genesis/modifiers.mjs";
import { validateHiveOrganisation } from "../hive/organisation.mjs";
import { syntheticMemoryRecords, retrieveMemory, appendSyntheticMemoryRecord } from "../genesis/memory-workshop.mjs";
import { proposalProfile } from "../genesis/authority-engine.mjs";
import { exportSettingsAsPcpGrant } from "../genesis/interop/pcp-adapter.mjs";
import { exportProposalAsContextRequest } from "../genesis/interop/context-layer-adapter.mjs";
import { exportCoordinationIntent, importLegatusEnvelope } from "../genesis/interop/legatus-adapter.mjs";
import { DurableCoordinationJournal, MemoryCasStorage } from "../waggle/hive-relay/governance.mjs";
import { randomUUID, createHash } from "node:crypto";

const schema = JSON.parse(await readFile(new URL("../genesis/gateway-manifest.schema.json", import.meta.url), "utf8"));
const fixedNow = Date.parse("2026-12-28T00:00:00.000Z");
const stable = value => Array.isArray(value) ? `[${value.map(stable).join(",")}]`
    : value && typeof value === "object" ? `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}:${stable(value[k])}`).join(",")}}` : JSON.stringify(value);
const digest = value => `urn:sha256:${createHash("sha256").update(stable(value)).digest("hex")}`;
const check = (ok, message) => { if (!ok) throw new Error(`TestLab assertion failed: ${message}`); };
async function rejects(fn, pattern) {
    try { await fn(); } catch (error) { if (pattern.test(String(error.message))) return String(error.message); throw error; }
    throw new Error(`TestLab expected rejection matching ${pattern}`);
}
const idOf = hive => hive.bundle.chain.at(-1).manifest.id;
const signer = hive => ({ bundle: hive.bundle, key: hive.key });
const policy = (id, principal, allowedActions, depth = 1) => ({ id, scope: "authority-ceiling",
    constraints: { allowedActions, allowedResources: ["memory://testlab/research"], maxDelegationDepth: depth, approvalRequired: true },
    consent: { mode: "founder", threshold: 1, eligiblePrincipals: [principal] },
    provenance: { source: "fixture:alv-testlab", version: "v1", effectiveAt: "2026-12-28T00:00:00.000Z" } });

export async function executeScenario(name, { preset, generations, branching, purpose }) {
    const keys = [], own = async (displayName, parent) => { const hive = await createGateway(displayName, schema, parent); keys.push(hive); return hive; };
    const root = await own("Disposable TestLab root");
    const checks = [], observed = [];
    const pass = (label, detail = "verified") => { checks.push({ label, result: "pass", detail }); };
    try {
        if (name === "genesis-lineage") {
            const child = await own("Disposable TestLab child", root), grandchild = await own("Disposable TestLab grandchild", child);
            const verification = await verifyBundle(grandchild.bundle, schema);
            check(verification.record.manifest.id === idOf(grandchild), "grandchild public identity verifies");
            check(grandchild.bundle.chain.length === 3, "three-level lineage depth");
            pass("root-child-grandchild lineage", "three independently generated P-256 key pairs; every ancestor signature verified");
            observed.push({ identityIds: keys.map(idOf), lineageDepth: grandchild.bundle.chain.length, authorityGranted: false });
        } else if (name === "queen-bee-family") {
            const plan = proposeRecursiveQueenBeePlan({ queen: idOf(root), label: "Disposable lineage", generations, offspringPerHive: branching });
            const family = await createRecursiveQueenBeeFamily(root, plan, schema);
            // The family constructor creates a distinct Genesis key pair for every
            // offspring. Retain those handles alongside the root for accurate cost
            // accounting and the existing finally-block reference release.
            keys.push(...family.map(item => item.hive));
            check(family.length > 0 && family.length <= 39, "family remains within local cap");
            for (const item of family) check((await verifyBundle(item.hive.bundle, schema)).record.manifest.id === idOf(item.hive), "offspring verifies");
            const maxDepth = Math.max(...family.map(item => item.generation));
            check(maxDepth === generations, "planned generation count materialized");
            pass("bounded Queen Bee family", `${family.length} independently keyed offspring across ${maxDepth} generations`);
            observed.push({ offspring: family.map(({ hive, role, generation, parentGateway }) => ({ identityId: idOf(hive), role, generation, parentGateway })), generations: maxDepth, branching });
        } else if (name === "authority-delegation") {
            const child = await own("Disposable authority child", root), grandchild = await own("Disposable authority grandchild", child);
            const trustedRoot = await trustRootLocally(root, schema, { humanConfirmed: true, acceptedAt: new Date(fixedNow).toISOString() });
            const rootSettings = await issueAdvancedSettings({ issuer: root, subjectHive: child, subjectId: idOf(child), trustedRoot,
                purpose, audience: "alv-testlab", scope: { resources: ["memory://testlab/research"], actions: ["read", "write"] },
                budget: { invocations: 4, contextBytes: 4096, receiptRecords: 4 }, context: { public: true, syntheticPrivate: false, secret: false },
                delegationDepth: 1, approvalRequired: true, issuedAt: new Date(fixedNow).toISOString(), expiresAt: new Date(fixedNow + 3600000).toISOString(), schema, now: fixedNow });
            const childSettings = await issueAdvancedSettings({ issuer: child, subjectHive: grandchild, subjectId: idOf(grandchild), trustedRoot,
                purpose, audience: "alv-testlab", scope: { resources: ["memory://testlab/research"], actions: ["read"] },
                budget: { invocations: 1, contextBytes: 512, receiptRecords: 1 }, context: { public: true, syntheticPrivate: false, secret: false },
                delegationDepth: 0, approvalRequired: true, issuedAt: new Date(fixedNow).toISOString(), expiresAt: new Date(fixedNow + 1800000).toISOString(),
                parent: { settings: rootSettings, subjectHive: child }, parentIssuer: root, schema, now: fixedNow });
            const resolveParent = commitment => commitment === rootSettings.commitment ? { settings: rootSettings, issuer: root, subjectHive: child } : null;
            await verifyAdvancedSettingsChain(childSettings, child, { schema, trustedRoot, subjectHive: grandchild, now: fixedNow, resolveParent });
            pass("scoped delegation attenuates", "read-only child, lower budgets, no remaining delegation, approval retained");
            await rejects(() => issueAdvancedSettings({ issuer: child, subjectHive: grandchild, subjectId: idOf(grandchild), trustedRoot,
                purpose, audience: "alv-testlab", scope: { resources: ["memory://other"], actions: ["admin"] }, budget: { invocations: 1, contextBytes: 10, receiptRecords: 1 },
                context: { public: true, syntheticPrivate: false, secret: false }, delegationDepth: 0, approvalRequired: true,
                issuedAt: new Date(fixedNow).toISOString(), expiresAt: new Date(fixedNow + 1000).toISOString(), parent: { settings: rootSettings, subjectHive: child }, parentIssuer: root, schema, now: fixedNow }), /exceeds parent/);
            pass("authority widening rejected");
            await rejects(() => verifyAdvancedSettingsChain(childSettings, child, { schema, trustedRoot, subjectHive: grandchild, now: fixedNow + 2 * 3600000, resolveParent }), /expired/);
            pass("expiry enforced");
            await rejects(() => verifyAdvancedSettingsChain(childSettings, child, { schema, trustedRoot, subjectHive: grandchild, now: fixedNow, resolveParent, revoked: new Set([rootSettings.commitment]) }), /revoked/);
            pass("ancestor revocation propagates in simulation");
            observed.push({ rootCommitment: rootSettings.commitment, childCommitment: childSettings.commitment, authorityGranted: false });
        } else if (name === "cooperation-topology") {
            const child = await own("Disposable cooperation child", root), rootId = idOf(root), childId = idOf(child);
            const organisation = { profile: "alv-hive-organisation-v0.1-experimental", version: 1, hiveId: "hive:testlab", identity: { profile: "genesis-gateway-id-v0.1", reference: rootId }, genomes: [],
                members: [{ identity: rootId, roles: ["steward"] }, { identity: childId, roles: ["researcher"] }],
                relationships: [{ kind: "cooperation", from: rootId, to: childId }, { kind: "cooperation", from: childId, to: rootId }], adapters: [],
                provenance: { source: "fixture:alv-testlab", version: "v1", createdAt: "2026-12-28T00:00:00.000Z" } };
            check(validateHiveOrganisation(organisation).authorityGranted === false, "cooperation does not grant authority");
            pass("reciprocal cooperation accepted", "cooperation links remain distinct from execution edges");
            const cyclic = structuredClone(organisation); cyclic.relationships = [{ kind: "execution-dependency", from: rootId, to: childId }, { kind: "execution-dependency", from: childId, to: rootId }];
            await rejects(() => validateHiveOrganisation(cyclic), /cycle/); pass("execution dependency cycle rejected");
            observed.push({ members: [rootId, childId], reciprocal: true, authorityGranted: false });
        } else if (name === "genome-modifiers") {
            const child = await own("Disposable Genome child", root), rootId = idOf(root), childId = idOf(child);
            const rootGenome = await createGenome({ genomeId: "testlab-genome", policies: [policy("root-read-only", rootId, ["read"], 0)], signers: [signer(root)], schema });
            const childGenome = await createGenome({ genomeId: "testlab-genome", revision: 2, parentCommitments: [rootGenome.commitment], policies: [policy("child-proposed-wider-policy", childId, ["read", "write"], 3)], signers: [signer(child)], schema });
            const chain = await verifyGenomeInheritance([rootGenome, childGenome], [{ bundle: root.bundle }, { bundle: child.bundle }], schema);
            check(evaluateGenomeAuthority(chain, { action: "read", resource: "memory://testlab/research", delegationDepth: 0, approvalRequired: true }).allowed, "inherited read permitted");
            await rejects(() => evaluateGenomeAuthority(chain, { action: "write", resource: "memory://testlab/research", delegationDepth: 0, approvalRequired: true }), /ceiling denied/);
            const base = governanceModifier("independent-agent", { eligiblePrincipals: [rootId] });
            const restrictive = { policies: [{ scope: "authority-ceiling", constraints: { allowedActions: ["read"], maxDelegationDepth: 0, approvalRequired: true } }] };
            const effective = composeAuthorityModifiers([base, restrictive]);
            check(effective.maxDelegationDepth === 0 && effective.approvalRequired === true, "modifier composition selects the most restrictive depth and preserves approval");
            pass("Genome inheritance and modifiers narrow authority", "child proposal cannot widen the root's signed read-only ceiling");
            observed.push({ genomeCommitments: chain.map(item => item.commitment), effectiveModifier: effective, writeAllowed: false });
        } else if (name === "memory-access") {
            const records = syntheticMemoryRecords();
            const ordinary = retrieveMemory(records, { principal: "reviewer", role: "project-member", budget: 500, now: fixedNow });
            check(ordinary.records.some(record => record.visibility === "public"), "public synthetic record retrievable");
            check(!ordinary.records.some(record => record.visibility === "confidential"), "confidential record withheld");
            await rejects(() => appendSyntheticMemoryRecord(records, { principal: "reviewer", role: "project-member", kind: "note", visibility: "internal", title: "Denied", body: "Synthetic" }), /cannot write/);
            const written = await appendSyntheticMemoryRecord(records, { principal: "hermes", role: "memory-writer", kind: "note", visibility: "internal", title: "TestLab synthetic finding", body: "This local fixture contains no participant data." });
            check(!written.duplicate && written.record.visibility === "internal", "authorized internal fixture write succeeds");
            pass("Memory role and visibility boundary", "synthetic retrieval and role-scoped write behaved as configured");
            observed.push({ retrievedRecordIds: ordinary.records.map(record => record.id), writeCommitment: written.commitment ?? written.record.commitment, confidentialReturned: false });
        } else if (name === "protocol-adapters") {
            const child = await own("Disposable adapter child", root), trustedRoot = await trustRootLocally(root, schema, { humanConfirmed: true, acceptedAt: new Date(fixedNow).toISOString() });
            const settings = await issueAdvancedSettings({ issuer: root, subjectHive: child, subjectId: idOf(child), trustedRoot, purpose, audience: "testlab", scope: { resources: ["memory://testlab/research"], actions: ["read.records"] },
                budget: { invocations: 1, contextBytes: 512, receiptRecords: 1 }, context: { public: true, syntheticPrivate: false, secret: false }, delegationDepth: 0, approvalRequired: false,
                issuedAt: new Date(fixedNow).toISOString(), expiresAt: new Date(fixedNow + 60000).toISOString(), schema, now: fixedNow });
            const principals = new Map([[idOf(root), { id: "urn:pcp:principal:testlab-root", kind: "principal" }], [idOf(child), { id: "urn:pcp:agent:testlab-child", kind: "agent" }]]);
            const pcp = await exportSettingsAsPcpGrant(settings, { verifySettings: async () => true, mapGatewayToPcp: async id => principals.get(id), mapPurpose: async () => "read.project_notes", mapBudget: async () => [{ unit: "actions", limit: 1 }],
                signNativeGrant: async () => ({ alg: "Ed25519", key_id: "urn:pcp:key:testlab", value: "A".repeat(86) }), verifyNativeGrant: async grant => grant.signature.alg === "Ed25519" });
            check(pcp.payload.signature.alg === "Ed25519", "PCP adapter keeps its distinct native signature shape");
            const proposal = { profile: proposalProfile, id: "testlab-context", actorGateway: idOf(child), action: "read", resource: "memory://testlab/research", purpose, audience: "testlab", contexts: [{ commitment: digest("synthetic context"), classification: "public", byteLength: 17 }] };
            const context = await exportProposalAsContextRequest(proposal, { mapGateway: async (_id, role) => role === "requester" ? { principal: "synthetic:requester", authenticated_by: "offline-fixture", client_instance: "testlab" } : `${role}:testlab`, mapPurposeCode: async () => "retrieve.context", mapTaskKind: async () => "retrieve", mapSelector: async () => "project.note", mapAction: async () => "read", validateNativeRequest: async request => request.context === undefined, now: fixedNow });
            check(context.payload.context === undefined, "Context Layer export does not include context payload");
            const intent = { thread: "testlab-thread", type: "handoff", parents: [], clock: { seq: 1, now: fixedNow }, signerGateway: idOf(child), payload: { contextRequest: context.payload.id } };
            const native = { legatus: 0, id: "testlab-envelope", thread: intent.thread, type: "handoff", parents: [], clock: intent.clock, signer: "urn:pcp:principal:testlab-child", payload: intent.payload, sig: "synthetic" };
            const envelope = await exportCoordinationIntent(intent, { mapGatewayToPcpPrincipal: async () => native.signer, buildNativeEnvelope: async () => native, verifyNativeEnvelope: async value => value.sig === "synthetic" });
            const observation = await importLegatusEnvelope(envelope.payload, { validateNativeEnvelope: async () => true, verifyNativeEnvelope: async () => true, mapPcpPrincipalToGateway: async () => idOf(child) });
            check(observation.authorityGranted === false, "Legatus observation does not grant authority");
            pass("PCP, Context Layer and Legatus adapter boundaries", "synthetic callback fixtures only; source signatures and trust systems remain distinct");
            observed.push({ pcp: pcp.verification.status, contextPayloadIncluded: false, legatusAuthorityGranted: false, limitations: pcp.unsupported });
        } else if (name === "legatus-journal") {
            const journal = new DurableCoordinationJournal(new MemoryCasStorage(), { clock: () => "2026-12-28T00:00:00.000Z" });
            const writer = await journal.acquireWriter("testlab-writer");
            const input = { eventId: "testlab-event-1", thread: "testlab-thread", nativeMove: "handoff", payload: { synthetic: true } };
            const first = await journal.append(input, writer), duplicate = await journal.append(input, writer);
            check(!first.duplicate && duplicate.duplicate, "handoff is idempotently recorded");
            await journal.acquireWriter("testlab-writer-2");
            await rejects(() => journal.append({ ...input, eventId: "testlab-event-stale" }, writer), /Stale writer/);
            const replay = await journal.replay(); check(replay.valid && replay.events.length === 1, "journal replay verifies one event");
            pass("Legatus coordination journal", "handoff recorded as evidence; no transition executed");
            observed.push({ eventCommitment: first.event.commitment, replayValid: replay.valid, transitionsExecuted: false });
        } else if (name === "combined-flow") {
            const child = await own("Disposable combined-flow child", root), rootId = idOf(root), childId = idOf(child);
            const genome = await createGenome({ genomeId: "combined-testlab", policies: [policy("combined-read", rootId, ["read"], 0)], signers: [signer(root)], schema });
            const chain = await verifyGenomeInheritance([genome], [{ bundle: root.bundle }], schema);
            evaluateGenomeAuthority(chain, { action: "read", resource: "memory://testlab/research", delegationDepth: 0, approvalRequired: true });
            const trustedRoot = await trustRootLocally(root, schema, { humanConfirmed: true, acceptedAt: new Date(fixedNow).toISOString() });
            const settings = await issueAdvancedSettings({ issuer: root, subjectHive: child, subjectId: childId, trustedRoot, purpose, audience: "testlab", scope: { resources: ["memory://testlab/research"], actions: ["read"] }, budget: { invocations: 1, contextBytes: 512, receiptRecords: 1 }, context: { public: true, syntheticPrivate: false, secret: false }, delegationDepth: 0, approvalRequired: true, issuedAt: new Date(fixedNow).toISOString(), expiresAt: new Date(fixedNow + 60000).toISOString(), schema, now: fixedNow });
            const memories = retrieveMemory(syntheticMemoryRecords(), { principal: "reviewer", role: "project-member", budget: 500, now: fixedNow });
            check(memories.records.length > 0 && settings.claims.subjectGateway === childId, "combined identity and synthetic context inputs valid");
            const org = { profile: "alv-hive-organisation-v0.1-experimental", version: 1, hiveId: "hive:combined-testlab", identity: { profile: "genesis-gateway-id-v0.1", reference: rootId }, genomes: chain.map(x => x.commitment), members: [{ identity: rootId, roles: ["steward"] }, { identity: childId, roles: ["reader"] }], relationships: [{ kind: "cooperation", from: rootId, to: childId }, { kind: "cooperation", from: childId, to: rootId }], adapters: [], provenance: { source: "fixture:alv-testlab", version: "v1", createdAt: "2026-12-28T00:00:00.000Z" } };
            check(validateHiveOrganisation(org).authorityGranted === false, "cooperation does not imply authority");
            const legatus = await importLegatusEnvelope({ legatus: 0, id: "combined-envelope", thread: "combined-thread", type: "handoff", parents: [], clock: { seq: 1, now: fixedNow }, signer: "urn:pcp:principal:combined", payload: {}, sig: "synthetic" }, { validateNativeEnvelope: async () => true, verifyNativeEnvelope: async () => true, mapPcpPrincipalToGateway: async () => childId });
            check(legatus.authorityGranted === false, "coordination is observation only");
            pass("combined cross-module scenario", "Genesis, Genome, authority scope, Memory, cooperation and Legatus remain separated");
            observed.push({ rootId, childId, genomeCommitment: genome.commitment, memoryIds: memories.records.map(x => x.id), coordinationAuthorityGranted: false });
        } else throw new Error(`Unknown experiment: ${name}`);
        return { checks, observed, keyPairs: keys.length };
    } finally {
        // Release all test-only key references; WebCrypto offers no secure zeroization guarantee.
        for (let index = 0; index < keys.length; index++) keys[index] = null;
        keys.length = 0;
    }
}

export function experimentCommitment(value) { return digest(value); }
export function newRunId() { return randomUUID(); }
