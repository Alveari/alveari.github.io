import { canonical, signGenomeValue, verifyBundle, verifyGenomeValue } from "./profile.mjs";

export const genomeProfile = "alv-genome-v0.1";
const method = "portal-p256-spki-sha256-v1";
const format = "ecdsa-p256-sha256-raw-rs-base64url";
const check = (ok, message) => { if (!ok) throw new Error(message); };
const digest = async value => "urn:sha256:" + Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonical(value)))), byte => byte.toString(16).padStart(2, "0")).join("");
const gatewayId = bundle => bundle.chain.at(-1).manifest.id;
const exact = (value, keys) => value && typeof value === "object" && !Array.isArray(value) && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));

function validatePolicy(policy) {
    check(exact(policy, ["id", "scope", "constraints", "consent", "provenance"]), "Genome policy has missing or unknown fields.");
    check(typeof policy.id === "string" && /^[a-z0-9][a-z0-9._-]{0,79}$/.test(policy.id) && ["governance", "authority-ceiling", "memory", "cooperation", "organisational"].includes(policy.scope), "Genome policy identity or scope is invalid.");
    check(policy.constraints && typeof policy.constraints === "object" && !Array.isArray(policy.constraints) && Object.keys(policy.constraints).length > 0, "Genome policy constraints must be a nonempty data object.");
    check(exact(policy.consent, ["mode", "threshold", "eligiblePrincipals"]) && ["founder", "unanimous", "quorum", "designated-stewards"].includes(policy.consent.mode) && Number.isInteger(policy.consent.threshold) && policy.consent.threshold >= 1 && policy.consent.threshold <= 100 && Array.isArray(policy.consent.eligiblePrincipals) && new Set(policy.consent.eligiblePrincipals).size === policy.consent.eligiblePrincipals.length && policy.consent.eligiblePrincipals.every(id => /^urn:sha256:[0-9a-f]{64}$/.test(id)), "Genome policy consent rule is invalid.");
    check(exact(policy.provenance, ["source", "version", "effectiveAt", ...(Object.hasOwn(policy.provenance ?? {}, "evidenceCommitments") ? ["evidenceCommitments"] : [])]) && typeof policy.provenance.source === "string" && policy.provenance.source.trim() && typeof policy.provenance.version === "string" && policy.provenance.version.trim() && Number.isFinite(Date.parse(policy.provenance.effectiveAt)), "Genome policy provenance is invalid.");
    if (policy.provenance.evidenceCommitments !== undefined) check(Array.isArray(policy.provenance.evidenceCommitments) && policy.provenance.evidenceCommitments.every(id => /^urn:sha256:[0-9a-f]{64}$/.test(id)), "Genome evidence commitments are invalid.");
}

export function validateGenome(genome, { knownExtensions = new Set(), allowUnsigned = false } = {}) {
    const keys = ["profile", "version", "genomeId", "revision", "parentCommitments", "createdAt", "policies", "extensions", "amendment", "commitment", "signatures"];
    check(exact(genome, keys) && genome.profile === genomeProfile && genome.version === 1, "Unsupported or malformed Genome profile.");
    check(typeof genome.genomeId === "string" && /^[a-z0-9][a-z0-9._-]{0,79}$/.test(genome.genomeId) && Number.isInteger(genome.revision) && genome.revision >= 1, "Genome ID or revision is invalid.");
    check(Array.isArray(genome.parentCommitments) && new Set(genome.parentCommitments).size === genome.parentCommitments.length && genome.parentCommitments.every(id => /^urn:sha256:[0-9a-f]{64}$/.test(id)), "Genome parent commitments are malformed.");
    check(Number.isFinite(Date.parse(genome.createdAt)) && Array.isArray(genome.policies) && genome.policies.length > 0 && new Set(genome.policies.map(policy => policy.id)).size === genome.policies.length, "Genome date or policies are invalid.");
    genome.policies.forEach(validatePolicy);
    check(genome.extensions && typeof genome.extensions === "object" && !Array.isArray(genome.extensions), "Genome extensions must be a namespaced object.");
    for (const [namespace, extension] of Object.entries(genome.extensions)) {
        check(/^[A-Za-z][A-Za-z0-9+.-]*:/.test(namespace) && exact(extension, ["critical", "value"]) && typeof extension.critical === "boolean", "Genome extension namespace or shape is invalid.");
        if (extension.critical) check(knownExtensions.has(namespace), `Unsupported critical Genome extension: ${namespace}`);
    }
    check(genome.amendment === null || exact(genome.amendment, ["proposalCommitment", "priorGenomeCommitment", "proposedAt", "consentThreshold", "eligiblePrincipals", "consents"]), "Genome amendment record is malformed.");
    if (genome.amendment) check(/^urn:sha256:[0-9a-f]{64}$/.test(genome.amendment.proposalCommitment) && /^urn:sha256:[0-9a-f]{64}$/.test(genome.amendment.priorGenomeCommitment) && Number.isInteger(genome.amendment.consentThreshold) && genome.amendment.consentThreshold > 0 && Array.isArray(genome.amendment.eligiblePrincipals) && Array.isArray(genome.amendment.consents), "Genome amendment threshold or provenance is invalid.");
    check(/^urn:sha256:[0-9a-f]{64}$/.test(genome.commitment) && Array.isArray(genome.signatures) && (allowUnsigned || genome.signatures.length > 0), "Genome commitment or signatures are missing.");
    return true;
}

export async function createGenome({ genomeId, revision = 1, parentCommitments = [], policies, extensions = {}, amendment = null, signers, schema, knownExtensions = new Set(), createdAt = new Date().toISOString() }) {
    check(Array.isArray(signers) && signers.length > 0, "Genome needs one or more explicit Genesis signers.");
    const claims = { profile: genomeProfile, version: 1, genomeId, revision, parentCommitments, createdAt, policies, extensions, amendment };
    const placeholder = { ...claims, commitment: "urn:sha256:" + "0".repeat(64), signatures: [] };
    validateGenome(placeholder, { knownExtensions, allowUnsigned: true });
    const commitment = await digest(claims), signatures = [];
    for (const signer of signers) {
        check(signer?.key && signer?.bundle, "Genome signer requires a local Genesis package and key.");
        await verifyBundle(signer.bundle, schema);
        const signerGateway = gatewayId(signer.bundle);
        check(!signatures.some(signature => signature.signerGateway === signerGateway), "Genome signer identities must be unique.");
        signatures.push({ signerGateway, method, format, value: await signGenomeValue(signer.key, { claims, commitment }) });
    }
    return { ...claims, commitment, signatures };
}

export async function verifyGenome(genome, signerBundles, schema, options = {}) {
    validateGenome(genome, options);
    const { commitment, signatures, ...claims } = genome;
    check(commitment === await digest(claims), "Genome commitment mismatch.");
    const packages = new Map();
    for (const item of signerBundles) {
        const verified = await verifyBundle(item.bundle, schema);
        packages.set(gatewayId(item.bundle), verified.publicKey);
    }
    const seen = new Set();
    for (const signature of signatures) {
        check(exact(signature, ["signerGateway", "method", "format", "value"]) && signature.method === method && signature.format === format && !seen.has(signature.signerGateway), "Genome signature profile or signer is invalid.");
        const key = packages.get(signature.signerGateway);
        check(key, "Genome signer package is missing.");
        await verifyGenomeValue(key, { claims, commitment }, signature.value);
        seen.add(signature.signerGateway);
    }
    if (genome.amendment) {
        const { consentBundles = [] } = options;
        const amendment = genome.amendment;
        check(amendment.consents.length >= amendment.consentThreshold && amendment.consents.every(item => item && typeof item.principal === "string" && item.signature?.signerGateway === item.principal && item.signature?.method === method && item.signature?.format === format), "Genome amendment consent threshold or signature profile is invalid.");
        const proposal = { profile: "alv-genome-amendment-v0.1", version: 1, genomeId: genome.genomeId, priorGenomeCommitment: amendment.priorGenomeCommitment, proposedAt: amendment.proposedAt, policies: genome.policies, eligiblePrincipals: amendment.eligiblePrincipals, consentThreshold: amendment.consentThreshold };
        check(await digest(proposal) === amendment.proposalCommitment, "Genome amendment proposal commitment mismatch.");
        const consentKeys = new Map();
        for (const item of consentBundles) { const verified = await verifyBundle(item.bundle, schema); consentKeys.set(gatewayId(item.bundle), verified.publicKey); }
        const consentIds = new Set();
        for (const consent of amendment.consents) {
            check(amendment.eligiblePrincipals.includes(consent.principal) && !consentIds.has(consent.principal), "Genome amendment consent is duplicate or ineligible.");
            const key = consentKeys.get(consent.principal); check(key, "Genome amendment consent package is missing.");
            await verifyGenomeValue(key, { proposalCommitment: amendment.proposalCommitment }, consent.signature.value);
            consentIds.add(consent.principal);
        }
        check(consentIds.size >= amendment.consentThreshold, "Genome amendment consent threshold is not met.");
    }
    return { valid: true, genomeId: genome.genomeId, revision: genome.revision, commitment, signers: [...seen], authorityGranted: false };
}

export async function proposeGenomeAmendment(genome, policies, { eligiblePrincipals, consentThreshold, proposedAt = new Date().toISOString() }) {
    validateGenome(genome);
    check(Array.isArray(eligiblePrincipals) && eligiblePrincipals.length > 0 && new Set(eligiblePrincipals).size === eligiblePrincipals.length && eligiblePrincipals.every(id => /^urn:sha256:[0-9a-f]{64}$/.test(id)), "Amendment eligible principals must be unique Genesis identifiers.");
    check(Number.isInteger(consentThreshold) && consentThreshold >= 1 && consentThreshold <= eligiblePrincipals.length, "Amendment consent threshold exceeds eligible principals.");
    policies.forEach(validatePolicy);
    const claims = { profile: "alv-genome-amendment-v0.1", version: 1, genomeId: genome.genomeId, priorGenomeCommitment: genome.commitment, proposedAt, policies, eligiblePrincipals: [...eligiblePrincipals].sort(), consentThreshold };
    return { ...claims, proposalCommitment: await digest(claims) };
}

export async function signGenomeConsent(proposal, signer, schema) {
    check(proposal?.profile === "alv-genome-amendment-v0.1" && signer?.key && signer?.bundle, "A valid Genome amendment and local signer are required.");
    const claims = { ...proposal }; delete claims.proposalCommitment;
    check(await digest(claims) === proposal.proposalCommitment, "Genome amendment proposal commitment mismatch.");
    await verifyBundle(signer.bundle, schema);
    const principal = gatewayId(signer.bundle);
    check(proposal.eligiblePrincipals.includes(principal), "Genome amendment signer is not eligible.");
    return { principal, signature: { signerGateway: principal, method, format, value: await signGenomeValue(signer.key, { proposalCommitment: proposal.proposalCommitment }) } };
}

export async function applyGenomeAmendment({ genome, priorSignerBundles, priorConsentBundles = [], proposal, consents, consentBundles, signers, schema }) {
    await verifyGenome(genome, priorSignerBundles, schema, { consentBundles: priorConsentBundles });
    check(proposal?.priorGenomeCommitment === genome.commitment && proposal.genomeId === genome.genomeId, "Amendment targets a different Genome revision.");
    const proposalClaims = { ...proposal }; delete proposalClaims.proposalCommitment;
    check(await digest(proposalClaims) === proposal.proposalCommitment, "Amendment proposal commitment mismatch.");
    check(Array.isArray(consents) && new Set(consents.map(item => item.principal)).size === consents.length && consents.length >= proposal.consentThreshold, "Amendment consent threshold is not met.");
    const packages = new Map();
    for (const item of consentBundles) { const verified = await verifyBundle(item.bundle, schema); packages.set(gatewayId(item.bundle), verified.publicKey); }
    for (const consent of consents) {
        check(proposal.eligiblePrincipals.includes(consent.principal) && consent.signature?.signerGateway === consent.principal && consent.signature.method === method && consent.signature.format === format, "Amendment consent is invalid or ineligible.");
        const key = packages.get(consent.principal); check(key, "Amendment consent signer package is missing.");
        await verifyGenomeValue(key, { proposalCommitment: proposal.proposalCommitment }, consent.signature.value);
    }
    const amendment = { proposalCommitment: proposal.proposalCommitment, priorGenomeCommitment: genome.commitment, proposedAt: proposal.proposedAt, consentThreshold: proposal.consentThreshold, eligiblePrincipals: proposal.eligiblePrincipals, consents };
    return createGenome({ genomeId: genome.genomeId, revision: genome.revision + 1, parentCommitments: [genome.commitment], policies: proposal.policies, extensions: genome.extensions, amendment, signers, schema });
}
