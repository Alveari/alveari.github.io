import { canonical, signOriginValue, verifyBundle, verifyOriginValue } from "./profile.mjs";

export const originProfile = "alv-genesis-origin-v0.1-experimental";
const method = "portal-p256-spki-sha256-v1";
const format = "ecdsa-p256-sha256-raw-rs-base64url";
const check = (ok, message) => { if (!ok) throw new Error(message); };
const digest = async value => "urn:sha256:" + Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonical(value)))), byte => byte.toString(16).padStart(2, "0")).join("");
const gatewayId = bundle => bundle.chain.at(-1).manifest.id;
const exact = (value, keys) => value && typeof value === "object" && !Array.isArray(value) && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));

export function validateOriginStatement(value) {
    const keys = ["profile", "version", "gateway", "pathway", "declaredAt", "cryptographicParents", "organisationalAffiliations", "genomeTemplateCommitment", "adoptionEvidence", "collectiveFounders", "consentThreshold", "provenance", "commitment", "signatures"];
    check(exact(value, keys) && value.profile === originProfile && value.version === 1, "Unsupported or malformed Genesis origin profile.");
    check(/^urn:sha256:[0-9a-f]{64}$/.test(value.gateway) && ["independent", "descendant", "genome-template", "adopted", "collectively-founded"].includes(value.pathway), "Origin gateway or founding pathway is invalid.");
    check(Number.isFinite(Date.parse(value.declaredAt)) && Array.isArray(value.cryptographicParents) && value.cryptographicParents.length <= 1, "Origin date or cryptographic-parent list is invalid.");
    for (const parent of value.cryptographicParents) check(exact(parent, ["gateway", "manifestCommitment"]) && /^urn:sha256:[0-9a-f]{64}$/.test(parent.gateway) && /^urn:sha256:[0-9a-f]{64}$/.test(parent.manifestCommitment), "Cryptographic parent references are malformed.");
    check(Array.isArray(value.organisationalAffiliations) && value.organisationalAffiliations.every(item => exact(item, ["organisation", "relationship"]) && typeof item.organisation === "string" && item.organisation.trim() && typeof item.relationship === "string" && item.relationship.trim()), "Organisational affiliations need named organisation and relationship labels.");
    check(value.genomeTemplateCommitment === null || /^urn:sha256:[0-9a-f]{64}$/.test(value.genomeTemplateCommitment), "Genome template commitment is invalid.");
    check(value.adoptionEvidence === null || exact(value.adoptionEvidence, ["adopterGateway", "evidenceCommitment"]) && /^urn:sha256:[0-9a-f]{64}$/.test(value.adoptionEvidence.adopterGateway) && /^urn:sha256:[0-9a-f]{64}$/.test(value.adoptionEvidence.evidenceCommitment), "Adoption evidence is malformed.");
    check(Array.isArray(value.collectiveFounders) && new Set(value.collectiveFounders).size === value.collectiveFounders.length && value.collectiveFounders.every(id => /^urn:sha256:[0-9a-f]{64}$/.test(id)), "Collective founder identities are malformed.");
    check(Number.isInteger(value.consentThreshold) && value.consentThreshold >= 1 && value.consentThreshold <= 100 && Array.isArray(value.provenance) && Array.isArray(value.signatures), "Origin consent or provenance fields are invalid.");
    if (value.pathway === "independent") check(value.cryptographicParents.length === 0 && value.genomeTemplateCommitment === null && value.adoptionEvidence === null && value.collectiveFounders.length === 0, "Independent origin cannot claim a founding parent, template, adoption, or collective.");
    if (value.pathway === "descendant") check(value.cryptographicParents.length === 1 && value.genomeTemplateCommitment === null && value.adoptionEvidence === null && value.collectiveFounders.length === 0, "Descendant origin requires exactly one cryptographic parent claim.");
    if (value.pathway === "genome-template") check(value.genomeTemplateCommitment !== null && value.adoptionEvidence === null && value.collectiveFounders.length === 0, "Genome-template origin requires a Genome commitment.");
    if (value.pathway === "adopted") check(value.adoptionEvidence !== null && value.genomeTemplateCommitment === null && value.collectiveFounders.length === 0, "Adopted origin requires adoption evidence commitment.");
    if (value.pathway === "collectively-founded") check(value.collectiveFounders.length >= 2 && value.consentThreshold <= value.collectiveFounders.length && value.genomeTemplateCommitment === null && value.adoptionEvidence === null, "Collective founding requires at least two founders and a valid threshold.");
    check(/^urn:sha256:[0-9a-f]{64}$/.test(value.commitment), "Origin commitment is invalid.");
    return true;
}

export async function createOriginStatement({ gatewayBundle, pathway, organisationalAffiliations = [], genomeTemplateCommitment = null, adoptionEvidence = null, collectiveFounders = [], consentThreshold = 1, provenance = [], signers, schema, declaredAt = new Date().toISOString() }) {
    const verified = await verifyBundle(gatewayBundle, schema), gateway = gatewayId(gatewayBundle);
    const previous = gatewayBundle.chain.at(-2);
    const cryptographicParents = previous ? [{ gateway: previous.manifest.id, manifestCommitment: previous.digest }] : [];
    const claims = { profile: originProfile, version: 1, gateway, pathway, declaredAt, cryptographicParents, organisationalAffiliations, genomeTemplateCommitment, adoptionEvidence, collectiveFounders, consentThreshold, provenance };
    validateOriginStatement({ ...claims, commitment: "urn:sha256:" + "0".repeat(64), signatures: [] });
    check(Array.isArray(signers) && signers.length > 0, "At least one explicit origin attestor is required.");
    const commitment = await digest(claims), signatures = [];
    for (const signer of signers) {
        check(signer?.key && signer?.bundle, "Origin attestor needs a local Genesis package and signing key.");
        const attestor = await verifyBundle(signer.bundle, schema), id = gatewayId(signer.bundle);
        check(attestor.record.manifest.id === id && !signatures.some(item => item.signerGateway === id), "Origin attestor identities must be valid and unique.");
        signatures.push({ signerGateway: id, method, format, value: await signOriginValue(signer.key, { claims, commitment }) });
    }
    const statement = { ...claims, commitment, signatures };
    return { statement, status: "experimental", verified: false, cryptographicChecksPassed: false, authorityGranted: false };
}

export async function verifyOriginStatement(statement, gatewayBundle, attestorBundles, schema) {
    validateOriginStatement(statement);
    const target = await verifyBundle(gatewayBundle, schema);
    check(gatewayId(gatewayBundle) === statement.gateway, "Origin subject does not match the supplied Genesis package.");
    const actualParent = gatewayBundle.chain.length > 1 ? gatewayBundle.chain.at(-2) : null;
    check(statement.cryptographicParents.length === (actualParent ? 1 : 0), "Origin cryptographic-parent claim does not match Genesis lineage.");
    if (actualParent) check(statement.cryptographicParents[0].gateway === actualParent.manifest.id && statement.cryptographicParents[0].manifestCommitment === actualParent.digest, "Origin parent differs from signed Genesis lineage.");
    const { commitment, signatures, ...claims } = statement;
    check(commitment === await digest(claims), "Origin statement commitment mismatch.");
    const packages = new Map();
    for (const item of attestorBundles) {
        const verified = await verifyBundle(item.bundle, schema);
        packages.set(gatewayId(item.bundle), verified.publicKey);
    }
    const seen = new Set();
    for (const item of signatures) {
        check(exact(item, ["signerGateway", "method", "format", "value"]) && item.method === method && item.format === format && !seen.has(item.signerGateway), "Origin signature method or signer is invalid.");
        const key = packages.get(item.signerGateway);
        check(key, "An origin attestor package is unavailable.");
        await verifyOriginValue(key, { claims, commitment }, item.value);
        seen.add(item.signerGateway);
    }
    check(seen.has(statement.gateway), "The subject Hive must attest to its own founding-origin statement.");
    if (statement.pathway === "descendant") check(seen.has(statement.cryptographicParents[0].gateway), "The cryptographic parent must attest to a descendant-origin statement.");
    if (statement.pathway === "adopted") check(seen.has(statement.adoptionEvidence.adopterGateway), "The adopting Hive must attest to the adoption statement.");
    if (statement.pathway === "collectively-founded") {
        check([...seen].every(id => statement.collectiveFounders.includes(id)) && seen.size >= statement.consentThreshold, "Collective founding consent threshold is not met by named founder signatures.");
    }
    check(target.record.manifest.id === statement.gateway, "Target Genesis identity changed during origin verification.");
    return { valid: true, status: "experimental", cryptographicChecksPassed: true, pathway: statement.pathway, authorityGranted: false, lineageCommitment: actualParent?.digest ?? null };
}
