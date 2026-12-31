import { canonical, verifyBundle, signAuthorityValue, verifyAuthorityValue } from "./profile.mjs";

export const authorityProfile = "alv-authority-workshop-v0.1";
const encoder = new TextEncoder();
const signatureMethod = "portal-p256-spki-sha256-v1";

function requireThat(condition, message) {
    if (!condition) throw new Error(message);
}

function gatewayId(hive) {
    return hive.bundle.chain.at(-1).manifest.id;
}

function iso(value, field) {
    requireThat(typeof value === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)
        && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value, "Invalid " + field + " timestamp.");
    return Date.parse(value);
}

function uniqueStrings(values, label) {
    requireThat(Array.isArray(values) && values.length > 0
        && values.every(value => typeof value === "string" && value.trim().length > 0)
        && new Set(values).size === values.length, "Invalid or duplicate " + label + ".");
    return [...values].sort();
}

async function sha256(value) {
    const bytes = await crypto.subtle.digest("SHA-256", encoder.encode(canonical(value)));
    return "urn:sha256:" + Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, "0")).join("");
}

function exact(value, keys) {
    return value && typeof value === "object" && !Array.isArray(value)
        && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
}

function scopeIsSubset(child, parent) {
    return child.every(value => parent.includes(value));
}

export async function issueAuthorityEnvelope({
    issuer, subjectId, purpose, audience = "local-genesis-workshop", resources, actions,
    issuedAt = new Date().toISOString(), notBefore = issuedAt,
    expiresAt = new Date(Date.parse(issuedAt) + 15 * 60_000).toISOString(),
    delegationAllowed = false, delegationDepth = 0, parentEnvelope = null,
    parentIssuer = null, schema, now = Date.parse(issuedAt), revoked = new Set()
}) {
    requireThat(issuer?.key && issuer?.bundle?.chain?.length, "An unlocked local issuer Hive is required.");
    const issuerId = gatewayId(issuer);
    requireThat(typeof subjectId === "string" && subjectId.startsWith("urn:sha256:"), "A Hive subject is required.");
    requireThat(typeof purpose === "string" && purpose.trim().length > 0 && [...purpose].length <= 240, "A bounded purpose is required.");
    requireThat(typeof audience === "string" && audience.trim().length > 0 && [...audience].length <= 240, "A bounded audience is required.");
    const start = iso(notBefore, "not-before");
    const issued = iso(issuedAt, "issued-at");
    const expires = iso(expiresAt, "expiry");
    requireThat(start >= issued && expires > start && issued <= now && now < expires, "Authority time window is invalid or inactive.");
    requireThat(Number.isInteger(delegationDepth) && delegationDepth >= 0 && delegationDepth <= 8
        && delegationAllowed === (delegationDepth > 0), "Delegation depth and permission must agree.");

    const normalizedResources = uniqueStrings(resources, "resources");
    const normalizedActions = uniqueStrings(actions, "actions");
    let parentGrantCommitment = null;
    if (parentEnvelope) {
        requireThat(parentIssuer && gatewayId(parentEnvelope.subjectHive) === issuerId,
            "The delegating Hive must be the subject of the parent grant.");
        const parent = await verifyAuthorityEnvelope(parentEnvelope.envelope, parentIssuer, { schema, now, revoked });
        const claims = parentEnvelope.envelope.claims;
        requireThat(claims.delegation.allowed && claims.delegation.remainingDepth > 0,
            "Parent grant does not permit further delegation.");
        requireThat(purpose === claims.purpose && audience === claims.audience,
            "Delegation must preserve the parent purpose and audience.");
        requireThat(scopeIsSubset(normalizedResources, claims.scope.resources)
            && scopeIsSubset(normalizedActions, claims.scope.actions), "Delegated scope exceeds its parent grant.");
        requireThat(expires <= Date.parse(claims.expiresAt), "Delegated authority cannot outlive its parent grant.");
        requireThat(delegationDepth <= claims.delegation.remainingDepth - 1,
            "Delegated authority exceeds the remaining delegation depth.");
        parentGrantCommitment = parent.commitment;
    }

    const claims = {
        issuer: { gateway: issuerId },
        subject: subjectId,
        purpose: purpose.trim(),
        audience: audience.trim(),
        scope: { resources: normalizedResources, actions: normalizedActions },
        issuedAt,
        notBefore,
        expiresAt,
        delegation: { allowed: delegationAllowed, remainingDepth: delegationDepth },
        parentGrantCommitment
    };
    const commitment = await sha256(claims);
    const signed = { profile: authorityProfile, commitment, claims };
    return {
        ...signed,
        signature: {
            method: signatureMethod,
            format: "ecdsa-p256-sha256-raw-rs-base64url",
            value: await signAuthorityValue(issuer.key, signed)
        }
    };
}

export async function verifyAuthorityEnvelope(envelope, issuer, { schema, now = Date.now(), revoked = new Set() } = {}) {
    requireThat(exact(envelope, ["profile", "commitment", "claims", "signature"])
        && envelope.profile === authorityProfile && exact(envelope.signature, ["method", "format", "value"]),
    "Malformed authority envelope.");
    const claims = envelope.claims;
    requireThat(exact(claims, ["issuer", "subject", "purpose", "audience", "scope", "issuedAt", "notBefore", "expiresAt", "delegation", "parentGrantCommitment"])
        && exact(claims.issuer, ["gateway"]) && exact(claims.scope, ["resources", "actions"])
        && exact(claims.delegation, ["allowed", "remainingDepth"]), "Malformed authority claims.");
    requireThat(envelope.signature.method === signatureMethod
        && envelope.signature.format === "ecdsa-p256-sha256-raw-rs-base64url"
        && typeof envelope.signature.value === "string", "Unsupported authority signature format.");
    requireThat(schema, "Genesis schema is required for authority verification.");
    const { record, publicKey } = await verifyBundle(issuer.bundle, schema);
    requireThat(record.manifest.id === claims.issuer.gateway, "Authority issuer does not match the Genesis key.");
    requireThat(typeof claims.subject === "string" && /^urn:sha256:[0-9a-f]{64}$/.test(claims.subject)
        && typeof claims.purpose === "string" && claims.purpose.trim().length > 0 && [...claims.purpose].length <= 240
        && typeof claims.audience === "string" && claims.audience.trim().length > 0 && [...claims.audience].length <= 240,
    "Malformed authority subject, purpose, or audience.");
    uniqueStrings(claims.scope.resources, "resources");
    uniqueStrings(claims.scope.actions, "actions");
    const issued = iso(claims.issuedAt, "issued-at");
    const start = iso(claims.notBefore, "not-before");
    const expires = iso(claims.expiresAt, "expiry");
    requireThat(start >= issued && expires > start && issued <= now && start <= now && now < expires,
        "Authority is not currently valid or has expired.");
    requireThat(typeof claims.delegation.allowed === "boolean" && Number.isInteger(claims.delegation.remainingDepth)
        && claims.delegation.remainingDepth >= 0 && claims.delegation.remainingDepth <= 8
        && claims.delegation.allowed === (claims.delegation.remainingDepth > 0), "Invalid delegation constraint.");
    requireThat(claims.parentGrantCommitment === null || /^urn:sha256:[0-9a-f]{64}$/.test(claims.parentGrantCommitment),
        "Invalid parent grant commitment.");
    requireThat(envelope.commitment === await sha256(claims), "Authority SHA-256 commitment mismatch.");
    requireThat(!revoked.has(envelope.commitment), "Authority grant is locally revoked in this simulation.");
    await verifyAuthorityValue(publicKey, { profile: envelope.profile, commitment: envelope.commitment, claims }, envelope.signature.value);
    return { claims, commitment: envelope.commitment, issuer: record.manifest.id };
}

export async function verifyAuthorityChain(envelope, issuer, { schema, now = Date.now(), revoked = new Set(), resolveParent, seen = new Set() } = {}) {
    requireThat(!seen.has(envelope?.commitment), "Authority delegation cycle detected.");
    const nextSeen = new Set(seen);
    nextSeen.add(envelope?.commitment);
    const child = await verifyAuthorityEnvelope(envelope, issuer, { schema, now, revoked });
    const parentCommitment = child.claims.parentGrantCommitment;
    if (parentCommitment === null) return child;
    requireThat(typeof resolveParent === "function", "Delegated authority requires its parent envelope for chain verification.");
    const parentRecord = await resolveParent(parentCommitment);
    requireThat(parentRecord?.envelope?.commitment === parentCommitment && parentRecord.issuer,
        "Parent authority envelope is missing or mismatched.");
    const parent = await verifyAuthorityChain(parentRecord.envelope, parentRecord.issuer, {
        schema, now, revoked, resolveParent, seen: nextSeen
    });
    requireThat(parent.claims.subject === child.claims.issuer.gateway
        && parent.claims.delegation.allowed && parent.claims.delegation.remainingDepth > 0,
    "Parent authority does not authorize this delegating Hive.");
    requireThat(child.claims.purpose === parent.claims.purpose && child.claims.audience === parent.claims.audience,
        "Delegated purpose or audience differs from the parent grant.");
    requireThat(scopeIsSubset(child.claims.scope.resources, parent.claims.scope.resources)
        && scopeIsSubset(child.claims.scope.actions, parent.claims.scope.actions)
        && Date.parse(child.claims.expiresAt) <= Date.parse(parent.claims.expiresAt)
        && child.claims.delegation.remainingDepth <= parent.claims.delegation.remainingDepth - 1,
    "Delegated authority exceeds its parent constraints.");
    return child;
}

export function simulateRevocation(envelope, at = new Date().toISOString()) {
    iso(at, "revocation");
    return { profile: authorityProfile, commitment: envelope.commitment, revokedAt: at, mode: "simulated-local" };
}

export async function verifyIntegrityCommitment(value, commitment) {
    return await sha256(value) === commitment;
}
