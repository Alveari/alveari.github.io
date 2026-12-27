import {
    canonical, verifyBundle, signDecisionReceiptValue, verifyDecisionReceiptValue
} from "./profile.mjs";
import { verifyAdvancedSettingsChain } from "./settings.mjs";
import { verifyGenomeInheritance, evaluateGenomeAuthority } from "./genome-authority.mjs";

export const proposalProfile = "alv-proposed-action-v0.1";
export const decisionReceiptProfile = "alv-authority-decision-receipt-v0.1";
export const authorityEngineProfile = "alv-authority-engine-v0.1";
const encoder = new TextEncoder();

function requireThat(condition, code, message = code) {
    if (!condition) throw Object.assign(new Error(message), { code });
}
function exact(value, keys) {
    return value && typeof value === "object" && !Array.isArray(value)
        && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
}
function trustedAnchor(value) {
    return exact(value, ["profile", "gateway", "manifestDigest", "acceptedAt", "confirmation"])
        && value.profile === "alv-local-trust-anchor-v0.1" && value.confirmation === "human-local"
        && /^urn:sha256:[0-9a-f]{64}$/.test(value.gateway)
        && /^urn:sha256:[0-9a-f]{64}$/.test(value.manifestDigest)
        && typeof value.acceptedAt === "string" && Number.isFinite(Date.parse(value.acceptedAt))
        && new Date(value.acceptedAt).toISOString() === value.acceptedAt;
}
async function hash(value) {
    return "urn:sha256:" + Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(canonical(value)))),
        byte => byte.toString(16).padStart(2, "0")).join("");
}

function validateProposal(proposal) {
    requireThat(exact(proposal, ["profile", "id", "actorGateway", "action", "resource", "purpose", "audience", "contexts"])
        && proposal.profile === proposalProfile, "invalid-proposal");
    requireThat(typeof proposal.id === "string" && proposal.id.length > 0 && proposal.id.length <= 200
        && /^urn:sha256:[0-9a-f]{64}$/.test(proposal.actorGateway), "invalid-proposal-identity");
    for (const field of ["action", "resource", "purpose", "audience"])
        requireThat(typeof proposal[field] === "string" && proposal[field].trim().length > 0 && [...proposal[field]].length <= 512,
            "invalid-proposal-field", "Invalid " + field + ".");
    requireThat(Array.isArray(proposal.contexts) && proposal.contexts.length <= 64, "invalid-context-list");
    const seen = new Set();
    for (const item of proposal.contexts) {
        requireThat(exact(item, ["commitment", "classification", "byteLength"])
            && /^urn:sha256:[0-9a-f]{64}$/.test(item.commitment)
            && ["public", "synthetic-private", "secret"].includes(item.classification)
            && Number.isSafeInteger(item.byteLength) && item.byteLength >= 0, "invalid-context-record");
        requireThat(!seen.has(item.commitment), "duplicate-context-record");
        seen.add(item.commitment);
    }
}

function stableReason(error) {
    if (typeof error?.code === "string") return error.code;
    const message = String(error?.message ?? "");
    if (/expired|not yet active|not currently valid/i.test(message)) return "authority-expired";
    if (/revoked/i.test(message)) return "authority-revoked";
    if (/cycle/i.test(message)) return "delegation-cycle";
    if (/exceed|scope/i.test(message)) return "authority-scope-denied";
    if (/signature|commitment|package|identity|issuer|subject|trust root/i.test(message)) return "authority-integrity-denied";
    return "authority-invalid";
}

/**
 * Evaluate one JSON action proposal without executing it. External policy inputs
 * are callbacks with explicit local trust; missing callbacks fail closed.
 */
export async function evaluateProposedAction({
    proposal, authority, trustedRoot, rootHive, schema, now = Date.now(), revoked = new Set(),
    usage = new Map(), approval, verifyApproval, verifyContext
}) {
    requireThat(rootHive?.key && trustedAnchor(trustedRoot) && Date.parse(trustedRoot.acceptedAt) <= now,
        "trusted-receipt-root-required", "A locally trusted root signing key is required to issue decision receipts.");
    const root = await verifyBundle(rootHive.bundle, schema);
    requireThat(root.record.manifest.id === trustedRoot.gateway && root.record.digest === trustedRoot.manifestDigest,
        "trusted-receipt-root-mismatch");

    // A non-JSON request cannot be named safely in a receipt. All JSON-shaped
    // proposals, including malformed ones, get a signed deny receipt.
    const proposalCommitment = await hash(proposal);
    let claims;
    let status = "deny", reason = "authority-invalid", nextUsage = null;
    let budgetCost = { invocations: 0, contextBytes: 0, receiptRecords: 0 };
    let budgetEvidence = [];
    let approvalStatus = "not-checked";
    try {
        validateProposal(proposal);
        requireThat(authority?.settings && authority.issuerHive && authority.subjectHive,
            "missing-authority-envelope");
        const verified = await verifyAdvancedSettingsChain(authority.settings, authority.issuerHive, {
            schema, trustedRoot, subjectHive: authority.subjectHive, now, revoked,
            resolveParent: authority.resolveParent
        });
        claims = verified.claims;
        requireThat(claims.subjectGateway === proposal.actorGateway, "actor-identity-mismatch");
        requireThat(claims.purpose === proposal.purpose && claims.audience === proposal.audience,
            "purpose-audience-mismatch");
        requireThat(claims.scope.actions.includes(proposal.action) && claims.scope.resources.includes(proposal.resource),
            "scope-denied");

        if (authority.genome) {
            const verifiedGenomes = await verifyGenomeInheritance(authority.genome.genomes,
                authority.genome.signerBundles, schema, {
                    consentBundles: authority.genome.consentBundles ?? [],
                    knownExtensions: authority.genome.knownExtensions ?? new Set()
                });
            evaluateGenomeAuthority(verifiedGenomes, {
                action: proposal.action, resource: proposal.resource,
                delegationDepth: claims.delegationDepth, approvalRequired: claims.approvalRequired
            });
        }

        let contextBytes = 0;
        for (const context of proposal.contexts) {
            requireThat(context.classification !== "secret", "secret-context-denied");
            requireThat(context.classification !== "public" || claims.context.public, "public-context-denied");
            requireThat(context.classification !== "synthetic-private" || claims.context.syntheticPrivate,
                "synthetic-context-denied");
            requireThat(typeof verifyContext === "function" && await verifyContext(context) === true,
                "context-integrity-unverified");
            contextBytes += context.byteLength;
            requireThat(Number.isSafeInteger(contextBytes), "context-budget-denied");
        }

        const cost = { invocations: 1, contextBytes, receiptRecords: 1 };
        budgetCost = { ...cost };
        const updates = [];
        for (const entry of verified.chain) {
            const before = usage.get(entry.commitment) ?? { invocations: 0, contextBytes: 0, receiptRecords: 0 };
            requireThat(exact(before, ["invocations", "contextBytes", "receiptRecords"])
                && Object.values(before).every(value => Number.isSafeInteger(value) && value >= 0), "invalid-budget-ledger");
            const after = Object.fromEntries(Object.keys(cost).map(key => [key, before[key] + cost[key]]));
            budgetEvidence.push({ authorityCommitment: entry.commitment, before: { ...before },
                limit: { ...entry.claims.budget }, requested: { ...cost } });
            requireThat(Object.keys(cost).every(key => after[key] <= entry.claims.budget[key]), "budget-exhausted");
            updates.push([entry.commitment, after]);
        }
        nextUsage = updates;
        if (claims.approvalRequired) {
            approvalStatus = "required-but-unverified";
            requireThat(typeof verifyApproval === "function" && await verifyApproval(approval, proposal, claims) === true,
                "approval-required");
            approvalStatus = "required-and-verified";
        } else approvalStatus = "not-required-by-signed-settings";
        status = "allow";
        reason = "all-local-checks-passed";
    } catch (error) {
        status = "deny";
        reason = stableReason(error);
        nextUsage = null;
    }

    const receiptClaims = {
        profile: decisionReceiptProfile,
        evaluatorGateway: root.record.manifest.id,
        proposalCommitment,
        authorityCommitment: authority?.settings?.commitment ?? null,
        actorGateway: proposal?.actorGateway ?? null,
        evaluatedAction: {
            action: typeof proposal?.action === "string" ? proposal.action : null,
            resource: typeof proposal?.resource === "string" ? proposal.resource : null,
            purpose: typeof proposal?.purpose === "string" ? proposal.purpose : null,
            audience: typeof proposal?.audience === "string" ? proposal.audience : null
        },
        decision: status,
        reason,
        budget: { requested: budgetCost, authorityChain: budgetEvidence },
        approvalStatus,
        issuedAt: new Date(now).toISOString(),
        evidenceCommitments: Array.isArray(proposal?.contexts)
            ? proposal.contexts.filter(item => typeof item?.commitment === "string").map(item => item.commitment).sort() : []
    };
    const commitment = await hash(receiptClaims);
    const signed = { profile: decisionReceiptProfile, commitment, claims: receiptClaims };
    const receipt = {
        ...signed,
        signature: {
            method: "portal-p256-spki-sha256-v1",
            format: "ecdsa-p256-sha256-raw-rs-base64url",
            value: await signDecisionReceiptValue(rootHive.key, signed)
        }
    };
    if (status === "allow" && nextUsage) for (const [commitment, next] of nextUsage) usage.set(commitment, next);
    return { decision: status, reason, receipt };
}

export async function verifyDecisionReceipt(receipt, rootHive, trustedRoot, schema) {
    requireThat(exact(receipt, ["profile", "commitment", "claims", "signature"])
        && receipt.profile === decisionReceiptProfile
        && exact(receipt.signature, ["method", "format", "value"])
        && receipt.signature.method === "portal-p256-spki-sha256-v1"
        && receipt.signature.format === "ecdsa-p256-sha256-raw-rs-base64url", "Malformed decision receipt.");
    const c = receipt.claims;
    requireThat(exact(c, ["profile", "evaluatorGateway", "proposalCommitment", "authorityCommitment", "actorGateway",
        "evaluatedAction", "decision", "reason", "budget", "approvalStatus", "issuedAt", "evidenceCommitments"])
        && c.profile === decisionReceiptProfile && /^urn:sha256:[0-9a-f]{64}$/.test(c.evaluatorGateway)
        && /^urn:sha256:[0-9a-f]{64}$/.test(c.proposalCommitment)
        && (c.authorityCommitment === null || /^urn:sha256:[0-9a-f]{64}$/.test(c.authorityCommitment))
        && (c.actorGateway === null || /^urn:sha256:[0-9a-f]{64}$/.test(c.actorGateway))
        && exact(c.evaluatedAction, ["action", "resource", "purpose", "audience"])
        && Object.values(c.evaluatedAction).every(value => value === null || typeof value === "string")
        && ["allow", "deny"].includes(c.decision) && typeof c.reason === "string" && c.reason.length > 0
        && exact(c.budget, ["requested", "authorityChain"])
        && exact(c.budget.requested, ["invocations", "contextBytes", "receiptRecords"])
        && Object.values(c.budget.requested).every(item => Number.isSafeInteger(item) && item >= 0)
        && Array.isArray(c.budget.authorityChain) && c.budget.authorityChain.length <= 32
        && c.budget.authorityChain.every(item => exact(item, ["authorityCommitment", "before", "limit", "requested"])
            && /^urn:sha256:[0-9a-f]{64}$/.test(item.authorityCommitment)
            && [item.before, item.limit, item.requested].every(value => exact(value, ["invocations", "contextBytes", "receiptRecords"])
                && Object.values(value).every(number => Number.isSafeInteger(number) && number >= 0)))
        && ["not-checked", "required-but-unverified", "required-and-verified", "not-required-by-signed-settings"].includes(c.approvalStatus)
        && typeof c.issuedAt === "string" && Number.isFinite(Date.parse(c.issuedAt))
        && new Date(c.issuedAt).toISOString() === c.issuedAt
        && Array.isArray(c.evidenceCommitments) && new Set(c.evidenceCommitments).size === c.evidenceCommitments.length
        && c.evidenceCommitments.every(value => /^urn:sha256:[0-9a-f]{64}$/.test(value)), "Malformed decision receipt claims.");
    const root = await verifyBundle(rootHive.bundle, schema);
    requireThat(trustedAnchor(trustedRoot) && Date.parse(trustedRoot.acceptedAt) <= Date.parse(c.issuedAt)
        && root.record.manifest.id === trustedRoot.gateway && root.record.digest === trustedRoot.manifestDigest
        && receipt.claims?.evaluatorGateway === trustedRoot.gateway, "Decision receipt root is not trusted.");
    requireThat(receipt.commitment === await hash(receipt.claims), "Decision receipt commitment mismatch.");
    await verifyDecisionReceiptValue(root.publicKey,
        { profile: receipt.profile, commitment: receipt.commitment, claims: receipt.claims }, receipt.signature.value);
    return { valid: true, decision: receipt.claims.decision, reason: receipt.claims.reason };
}

/** Stateful local evaluator that retains budgets and simulated revocations. */
export class AuthorityEvaluationEngine {
    #usage = new Map();
    #revoked = new Set();
    #schema;
    #trustedRoot;
    #rootHive;
    #verifyApproval;
    #verifyContext;
    #now;

    constructor({ schema, trustedRoot, rootHive, verifyApproval, verifyContext, now = () => Date.now() } = {}) {
        requireThat(schema && rootHive?.key && trustedAnchor(trustedRoot)
            && typeof now === "function", "engine-configuration-required");
        this.#schema = schema;
        this.#trustedRoot = trustedRoot;
        this.#rootHive = rootHive;
        this.#verifyApproval = verifyApproval;
        this.#verifyContext = verifyContext;
        this.#now = now;
    }

    async evaluate(proposal, authority, { approval } = {}) {
        return evaluateProposedAction({
            proposal, authority, trustedRoot: this.#trustedRoot, rootHive: this.#rootHive,
            schema: this.#schema, now: this.#now(), revoked: this.#revoked, usage: this.#usage,
            approval, verifyApproval: this.#verifyApproval, verifyContext: this.#verifyContext
        });
    }

    revoke(commitment) {
        requireThat(typeof commitment === "string" && /^urn:sha256:[0-9a-f]{64}$/.test(commitment),
            "revocation-commitment-required");
        this.#revoked.add(commitment);
    }

    usageFor(commitment) {
        const value = this.#usage.get(commitment);
        return value ? Object.freeze({ ...value }) : Object.freeze({ invocations: 0, contextBytes: 0, receiptRecords: 0 });
    }
}
