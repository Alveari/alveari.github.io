import { canonical, verifyBundle, signSettingsValue, verifySettingsValue } from "./profile.mjs";

export const settingsProfile = "alv-advanced-settings-v0.1";
const encoder = new TextEncoder();
const signatureMethod = "portal-p256-spki-sha256-v1";
const signatureFormat = "ecdsa-p256-sha256-raw-rs-base64url";

function requireThat(condition, message) { if (!condition) throw new Error(message); }
function exact(value, keys) { return value && typeof value === "object" && !Array.isArray(value)
    && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key)); }
function idOf(hive) { return hive.bundle.chain.at(-1).manifest.id; }
function date(value) {
    requireThat(typeof value === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)
        && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value, "Invalid settings timestamp.");
    return Date.parse(value);
}
function unique(values, name) {
    requireThat(Array.isArray(values) && values.length > 0 && values.every(x => typeof x === "string" && x.trim())
        && new Set(values).size === values.length, "Invalid or duplicate settings " + name + ".");
    return [...values].sort();
}
async function digest(value) {
    const bytes = await crypto.subtle.digest("SHA-256", encoder.encode(canonical(value)));
    return "urn:sha256:" + Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, "0")).join("");
}
function subset(values, parent) { return values.every(value => parent.includes(value)); }

export async function trustRootLocally(hive, schema, { humanConfirmed, acceptedAt = new Date().toISOString() } = {}) {
    requireThat(humanConfirmed === true, "A human must explicitly confirm this local trust anchor.");
    const { record } = await verifyBundle(hive.bundle, schema);
    date(acceptedAt);
    return Object.freeze({
        profile: "alv-local-trust-anchor-v0.1", gateway: record.manifest.id,
        manifestDigest: record.digest, acceptedAt, confirmation: "human-local"
    });
}

export async function issueAdvancedSettings({
    issuer, subjectHive, subjectId, trustedRoot, purpose, audience = "local-genesis-workshop", scope,
    budget = { invocations: 0, contextBytes: 0, receiptRecords: 0 },
    context = { public: true, syntheticPrivate: false, secret: false },
    delegationDepth = 0, approvalRequired = true, issuedAt = new Date().toISOString(),
    expiresAt = new Date(Date.parse(issuedAt) + 15 * 60_000).toISOString(),
    parent = null, parentIssuer = null, schema, now = Date.parse(issuedAt), revoked = new Set()
}) {
    requireThat(issuer?.key && trustedRoot?.profile === "alv-local-trust-anchor-v0.1"
        && trustedRoot.confirmation === "human-local", "An explicitly trusted local root is required.");
    const issuerGateway = idOf(issuer);
    requireThat(subjectHive?.bundle && subjectId !== issuerGateway && /^urn:sha256:[0-9a-f]{64}$/.test(subjectId), "Settings subject must be an independent Hive.");
    const subjectRecord = (await verifyBundle(subjectHive.bundle, schema)).record;
    requireThat(subjectRecord.manifest.id === subjectId, "Settings subject does not match a valid Genesis package.");
    requireThat(typeof purpose === "string" && purpose.trim() && [...purpose].length <= 240, "A bounded purpose is required.");
    requireThat(typeof audience === "string" && audience.trim() && [...audience].length <= 240, "A bounded audience is required.");
    requireThat(Number.isInteger(delegationDepth) && delegationDepth >= 0 && delegationDepth <= 3, "Delegation depth must be from zero to three.");
    requireThat(typeof approvalRequired === "boolean", "Approval requirement must be explicit.");
    const issued = date(issuedAt), expiry = date(expiresAt);
    requireThat(issued <= now && expiry > now, "Settings are expired or not yet active.");
    requireThat(budget && ["invocations", "contextBytes", "receiptRecords"].every(key => Number.isSafeInteger(budget[key]) && budget[key] >= 0)
        && Object.keys(budget).length === 3, "Invalid bounded settings budget.");
    requireThat(context && typeof context.public === "boolean" && typeof context.syntheticPrivate === "boolean"
        && context.secret === false && Object.keys(context).length === 3, "Secret context cannot be enabled in this prototype.");
    const resources = unique(scope?.resources, "resources"), actions = unique(scope?.actions, "actions");
    let parentCommitment = null;
    if (parent) {
        requireThat(parentIssuer && idOf(parent.subjectHive) === issuerGateway, "Delegating Hive must hold the parent settings.");
        const root = await verifyAdvancedSettingsChain(parent.settings, parentIssuer, {
            schema, trustedRoot, subjectHive: parent.subjectHive, now, revoked, resolveParent: parent.resolveParent
        });
        const pc = parent.settings.claims;
        requireThat(pc.subjectGateway === issuerGateway, "Parent settings subject does not match issuer.");
        requireThat(purpose === pc.purpose && audience === pc.audience, "Delegation must preserve purpose and audience.");
        requireThat(subset(resources, pc.scope.resources) && subset(actions, pc.scope.actions), "Delegated scope exceeds parent settings.");
        requireThat(expiry <= Date.parse(pc.expiresAt), "Settings cannot outlive the parent.");
        requireThat(delegationDepth <= pc.delegationDepth - 1, "Delegated depth exceeds parent settings.");
        requireThat(Object.keys(budget).every(key => budget[key] <= pc.budget[key]), "Delegated budget exceeds parent settings.");
        requireThat((!context.public || pc.context.public) && (!context.syntheticPrivate || pc.context.syntheticPrivate), "Delegated context disclosure exceeds parent settings.");
        requireThat(!pc.approvalRequired || approvalRequired, "Delegated settings cannot remove a required approval gate.");
        parentCommitment = root.commitment;
    } else requireThat(issuerGateway === trustedRoot.gateway, "Only the explicitly trusted root can issue root settings.");

    const claims = {
        issuerGateway, subjectGateway: subjectId, trustedRootGateway: trustedRoot.gateway,
        purpose: purpose.trim(), audience: audience.trim(),
        scope: { resources, actions }, budget: { ...budget }, context: { ...context },
        delegationDepth, approvalRequired, issuedAt, expiresAt, parentCommitment
    };
    const commitment = await digest(claims);
    const signed = { profile: settingsProfile, commitment, claims };
    return { ...signed, signature: {
        method: signatureMethod, format: signatureFormat,
        value: await signSettingsValue(issuer.key, signed)
    } };
}

export async function verifyAdvancedSettings(settings, issuer, { schema, trustedRoot, subjectHive, now = Date.now(), revoked = new Set() } = {}) {
    requireThat(exact(settings, ["profile", "commitment", "claims", "signature"])
        && settings.profile === settingsProfile && exact(settings.signature, ["method", "format", "value"])
        && settings.signature.method === signatureMethod && settings.signature.format === signatureFormat
        && typeof settings.signature.value === "string",
    "Malformed or unsupported Advanced Settings envelope.");
    const claims = settings.claims;
    requireThat(exact(claims, ["issuerGateway", "subjectGateway", "trustedRootGateway", "purpose", "audience", "scope", "budget", "context", "delegationDepth", "approvalRequired", "issuedAt", "expiresAt", "parentCommitment"])
        && exact(claims.scope, ["resources", "actions"]) && exact(claims.budget, ["invocations", "contextBytes", "receiptRecords"])
        && exact(claims.context, ["public", "syntheticPrivate", "secret"]), "Malformed Advanced Settings claims.");
    unique(claims.scope.resources, "resources"); unique(claims.scope.actions, "actions");
    requireThat(Object.values(claims.budget).every(value => Number.isSafeInteger(value) && value >= 0)
        && typeof claims.context.public === "boolean" && typeof claims.context.syntheticPrivate === "boolean"
        && claims.context.secret === false && Number.isInteger(claims.delegationDepth)
        && claims.delegationDepth >= 0 && claims.delegationDepth <= 3 && typeof claims.approvalRequired === "boolean"
        && (claims.parentCommitment === null || /^urn:sha256:[0-9a-f]{64}$/.test(claims.parentCommitment)),
    "Advanced Settings limits or identity references are invalid.");
    requireThat(idOf(issuer) === claims.issuerGateway, "Settings issuer key does not match the issuer identity.");
    requireThat(trustedRoot?.profile === "alv-local-trust-anchor-v0.1" && trustedRoot.confirmation === "human-local"
        && trustedRoot.gateway === claims.trustedRootGateway, "Settings trust root is not explicitly accepted locally.");
    const { record, publicKey } = await verifyBundle(issuer.bundle, schema);
    requireThat(record.manifest.id === claims.issuerGateway && claims.subjectGateway !== claims.issuerGateway,
        "Settings identity binding is invalid.");
    if (claims.parentCommitment === null) requireThat(record.digest === trustedRoot.manifestDigest,
        "Trusted root package does not match the locally accepted trust anchor.");
    requireThat(subjectHive?.bundle, "A signed Genesis package for the settings subject is required.");
    const subjectRecord = (await verifyBundle(subjectHive.bundle, schema)).record;
    requireThat(subjectRecord.manifest.id === claims.subjectGateway, "Settings subject package has invalid identity or lineage.");
    const start = date(claims.issuedAt), expiry = date(claims.expiresAt);
    requireThat(start <= now && expiry > now, "Settings are expired or not yet active.");
    requireThat(settings.commitment === await digest(claims), "Settings SHA-256 commitment mismatch.");
    requireThat(!revoked.has(settings.commitment), "Settings are locally revoked in this simulation.");
    await verifySettingsValue(publicKey, { profile: settings.profile, commitment: settings.commitment, claims }, settings.signature.value);
    return { claims, commitment: settings.commitment };
}

export async function verifyAdvancedSettingsChain(settings, issuer, { schema, trustedRoot, subjectHive, now = Date.now(), revoked = new Set(), resolveParent, seen = new Set() } = {}) {
    requireThat(!seen.has(settings?.commitment), "Advanced Settings delegation cycle detected.");
    const next = new Set(seen); next.add(settings?.commitment);
    const child = await verifyAdvancedSettings(settings, issuer, { schema, trustedRoot, subjectHive, now, revoked });
    const parentCommitment = child.claims.parentCommitment;
    if (parentCommitment === null) {
        requireThat(child.claims.issuerGateway === trustedRoot.gateway, "Root settings were not issued by the trusted root.");
        return { ...child, chain: [child] };
    }
    requireThat(typeof resolveParent === "function", "Delegated settings require their parent chain.");
    const parentRecord = await resolveParent(parentCommitment);
    requireThat(parentRecord?.settings?.commitment === parentCommitment && parentRecord.issuer && parentRecord.subjectHive,
        "Parent settings are missing or mismatched.");
    const parent = await verifyAdvancedSettingsChain(parentRecord.settings, parentRecord.issuer, {
        schema, trustedRoot, subjectHive: parentRecord.subjectHive, now, revoked, resolveParent, seen: next
    });
    const pc = parent.claims, cc = child.claims;
    requireThat(pc.subjectGateway === cc.issuerGateway && pc.trustedRootGateway === cc.trustedRootGateway,
        "Settings chain identity or root binding is invalid.");
    requireThat(pc.purpose === cc.purpose && pc.audience === cc.audience
        && subset(cc.scope.resources, pc.scope.resources) && subset(cc.scope.actions, pc.scope.actions)
        && Date.parse(cc.expiresAt) <= Date.parse(pc.expiresAt)
        && cc.delegationDepth <= pc.delegationDepth - 1
        && Object.keys(cc.budget).every(key => cc.budget[key] <= pc.budget[key])
        && (!cc.context.public || pc.context.public) && (!cc.context.syntheticPrivate || pc.context.syntheticPrivate)
        && (!pc.approvalRequired || cc.approvalRequired), "Delegated settings exceed parent authority.");
    return { ...child, chain: [...parent.chain, child] };
}

export function eraseAdvancedSettingsForHive(records, revocations, roots, id) {
    roots.delete(id);
    const removed = new Set();
    let changed;
    do {
        changed = false;
        for (const [commitment, record] of records) {
            if (record.issuerId === id || record.subjectId === id || record.rootId === id || removed.has(record.parentCommitment)) {
                records.delete(commitment); revocations.delete(commitment); removed.add(commitment); changed = true;
            }
        }
    } while (changed);
    return removed.size;
}
