import { canonical, verifyBundle } from "./profile.mjs";

export const authorityLimitsProfile = "alv-authority-limits-v0.2-experimental";
const signatureMethod = "portal-p256-spki-sha256-v1";
const signatureFormat = "ecdsa-p256-sha256-raw-rs-base64url";
const enc = new TextEncoder();
const fixedDurations = Object.freeze({ "15m": 15 * 60_000, "1h": 60 * 60_000, "24h": 24 * 60 * 60_000, "7d": 7 * 24 * 60 * 60_000, "30d": 30 * 24 * 60 * 60_000 });
function requireThat(ok, message) { if (!ok) throw new Error(message); }
function b64(bytes) { return btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/u, ""); }
function decode(value) { return Uint8Array.from(atob(value.replaceAll("-", "+").replaceAll("_", "/")), c => c.charCodeAt(0)); }
async function digest(value) { const bytes = await crypto.subtle.digest("SHA-256", enc.encode(canonical(value))); return "urn:sha256:" + Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, "0")).join(""); }
async function sign(key, value) { return b64(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(canonical(["alvearium-genesis-portal-v1", "authority-limits-v0.2-experimental", value])))); }
async function verify(publicKey, value, signature) { requireThat(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, publicKey, decode(signature), enc.encode(canonical(["alvearium-genesis-portal-v1", "authority-limits-v0.2-experimental", value]))), "Experimental authority profile signature is invalid."); }

export function lifetimeFromPreset(preset, issuedAt = new Date().toISOString()) {
    const issued = Date.parse(issuedAt); requireThat(Number.isFinite(issued), "Issue time must be a valid date.");
    if (preset === "until-revoked") return { mode: "until-revoked", issuedAt: new Date(issued).toISOString(), expiresAt: null };
    requireThat(Object.hasOwn(fixedDurations, preset), "Choose a supported finite lifetime or until-revoked.");
    return { mode: "fixed", issuedAt: new Date(issued).toISOString(), expiresAt: new Date(issued + fixedDurations[preset]).toISOString() };
}

export function validateAuthorityLimits(value, { now = Date.now(), revoked = new Set() } = {}) {
    const allowed=new Set(["profile","version","issuer","trustedRootGateway","subject","purpose","resources","actions","budgets","delegationDepth","approvalThreshold","lifetime","commitment","signature"]);
    requireThat(value&&Object.keys(value).length===allowed.size&&Object.keys(value).every(key=>allowed.has(key)),"Authority profile contains unknown fields or executable material.");
    requireThat(value?.profile === authorityLimitsProfile && value.version === 2, "Unsupported authority-limits profile.");
    requireThat(/^urn:sha256:[0-9a-f]{64}$/u.test(value.issuer) && /^urn:sha256:[0-9a-f]{64}$/u.test(value.trustedRootGateway) && /^urn:sha256:[0-9a-f]{64}$/u.test(value.subject) && value.issuer !== value.subject, "Authority issuer and subject identities are invalid.");
    requireThat(typeof value.purpose === "string" && value.purpose.trim() && value.purpose.length <= 240, "A bounded purpose is required.");
    for (const key of ["resources", "actions"]) requireThat(Array.isArray(value[key]) && value[key].length > 0 && new Set(value[key]).size === value[key].length && value[key].every(x => typeof x === "string" && x.trim()), `Invalid ${key} scope.`);
    requireThat(value.budgets && ["invocations", "contextBytes", "receiptRecords", "computationalUnits"].every(k => Number.isSafeInteger(value.budgets[k]) && value.budgets[k] >= 0) && Object.keys(value.budgets).length === 4, "Every independent resource budget must be bounded.");
    requireThat(Number.isInteger(value.delegationDepth) && value.delegationDepth >= 0 && value.delegationDepth <= 8, "Delegation depth is independently bounded at eight.");
    requireThat(Number.isInteger(value.approvalThreshold) && value.approvalThreshold >= 1 && value.approvalThreshold <= 100, "Approval threshold is invalid.");
    requireThat(value.lifetime && Object.keys(value.lifetime).length===3 && Object.keys(value.lifetime).every(k=>["mode","issuedAt","expiresAt"].includes(k)) && ["fixed", "until-revoked"].includes(value.lifetime.mode) && Number.isFinite(Date.parse(value.lifetime.issuedAt)), "Lifetime profile is malformed.");
    requireThat(value.signature && Object.keys(value.signature).length===3 && Object.keys(value.signature).every(k=>["method","format","value"].includes(k)),"Authority signature object is malformed.");
    if (value.lifetime.mode === "fixed") requireThat(value.lifetime.expiresAt && Date.parse(value.lifetime.expiresAt) > now, "Fixed-lifetime authority is expired or malformed.");
    else requireThat(value.lifetime.expiresAt === null, "Until-revoked lifetime must use an explicit null expiry.");
    requireThat(value.signature?.method === signatureMethod && value.signature.format === signatureFormat && typeof value.signature.value === "string", "Unsupported authority-limits signature format.");
    requireThat(!revoked.has(value.commitment), "Authority profile is locally revoked.");
    return true;
}

export async function issueAuthorityLimits({ issuer, subject, purpose, resources, actions, budgets, delegationDepth, approvalThreshold, lifetime, trustedRoot, schema, now = Date.now() }) {
    requireThat(issuer?.key && issuer?.bundle && typeof subject === "string", "A local signing Hive and a subject identity are required.");
    const verified=await verifyBundle(issuer.bundle,schema), issuerId=verified.record.manifest.id;
    requireThat(trustedRoot?.profile==="alv-local-trust-anchor-v0.1"&&trustedRoot.confirmation==="human-local"&&trustedRoot.gateway===issuerId,"An explicit human-local trust anchor matching the issuer is required.");
    const claims = { profile: authorityLimitsProfile, version: 2, issuer: issuerId, trustedRootGateway:trustedRoot.gateway, subject, purpose: purpose.trim(),
        resources: [...new Set(resources)], actions: [...new Set(actions)], budgets: { ...budgets }, delegationDepth, approvalThreshold, lifetime: { ...lifetime } };
    const value = { ...claims, signature: { method: signatureMethod, format: signatureFormat, value: "pending" } };
    value.signature.value = await sign(issuer.key, claims);
    value.commitment = await digest(claims);
    validateAuthorityLimits(value, { now });
    return value;
}

export async function verifyAuthorityLimits(value, issuer, { schema, trustedRoot, now = Date.now(), revoked = new Set() } = {}) {
    validateAuthorityLimits(value, { now, revoked });
    const verified=await verifyBundle(issuer?.bundle,schema),record=verified.record,publicKey=verified.publicKey;
    requireThat(record?.manifest?.id === value.issuer && trustedRoot?.profile==="alv-local-trust-anchor-v0.1"&&trustedRoot.confirmation==="human-local"&&trustedRoot.gateway===value.trustedRootGateway&&value.issuer===value.trustedRootGateway, "Authority issuer package or explicit root trust does not match profile.");
    const { signature, commitment, ...claims } = value;
    requireThat(commitment === await digest(claims), "Authority profile integrity commitment mismatch.");
    await verify(publicKey, claims, signature.value);
    return { valid: true, commitment, expiresAt: value.lifetime.expiresAt, untilRevoked: value.lifetime.mode === "until-revoked" };
}
