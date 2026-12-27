const profile = "alvearium-genesis-portal-v1";
const method = "portal-p256-spki-sha256-v1";
const curve = { name: "ECDSA", namedCurve: "P-256" };
const algorithm = { name: "ECDSA", hash: "SHA-256" };
const encoder = new TextEncoder();
export const maxDepth = 32;
export const maxFileBytes = 256 * 1024;

function requireThat(condition, message) {
    if (!condition) throw new Error(message);
}

function exact(value, ...keys) {
    return value && typeof value === "object" && !Array.isArray(value)
        && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
}

export function canonical(value) {
    if (typeof value === "string") {
        requireThat(!/[\uD800-\uDFFF]/u.test(value), "JSON contains an unpaired surrogate.");
    }
    if (typeof value === "number") requireThat(Number.isFinite(value), "Invalid JSON number.");
    if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
    if (value !== null && typeof value === "object") {
        return "{" + Object.keys(value).sort().map(key => canonical(key) + ":" + canonical(value[key])).join(",") + "}";
    }
    return JSON.stringify(value);
}

export function parseFile(source) {
    requireThat(encoder.encode(source).length <= maxFileBytes, "File exceeds 256 KiB.");
    const value = JSON.parse(source);
    const stack = [];
    // JSON.parse checks grammar. This scan preserves member names before duplicate keys are lost.
    const tokens = /"(?:[^"\\]|\\[\s\S])*"\s*:|"(?:[^"\\]|\\[\s\S])*"|[{}\[\]]/g;
    for (const [token] of source.matchAll(tokens)) {
        if (token === "{") stack.push(new Set());
        else if (token === "[") stack.push(null);
        else if (token === "}" || token === "]") stack.pop();
        else if (token.endsWith(":") && stack.at(-1)) {
            const key = JSON.parse(token.slice(0, -1));
            requireThat(!stack.at(-1).has(key), "JSON contains a duplicate member.");
            stack.at(-1).add(key);
        }
        requireThat(stack.length <= 32, "JSON nesting exceeds the supported limit.");
    }
    canonical(value);
    return value;
}

function hex(bytes) {
    return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, "0")).join("");
}

function base64(bytes) {
    return btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function decode(value, limit = 256) {
    requireThat(typeof value === "string" && value.length <= limit && /^[\w-]+$/.test(value), "Invalid key or signature encoding.");
    const bytes = Uint8Array.from(atob(value.replaceAll("-", "+").replaceAll("_", "/")), char => char.charCodeAt(0));
    requireThat(base64(bytes) === value, "Non-canonical key or signature encoding.");
    return bytes;
}

async function digest(bytes) {
    return "urn:sha256:" + hex(await crypto.subtle.digest("SHA-256", bytes));
}

async function sign(key, context, value) {
    return base64(await crypto.subtle.sign(algorithm, key, encoder.encode(canonical([profile, context, value]))));
}

async function checkSignature(key, context, value, signature) {
    requireThat(await crypto.subtle.verify(algorithm, key, decode(signature), encoder.encode(canonical([profile, context, value]))), "Invalid " + context + " signature.");
}

// Authority workshop envelopes use a distinct signing context. This keeps their
// signatures domain-separated from Genesis manifest, lineage, and local grants.
export async function signAuthorityValue(key, value) {
    return sign(key, "authority-envelope-v1", value);
}

export async function verifyAuthorityValue(publicKey, value, signature) {
    await checkSignature(publicKey, "authority-envelope-v1", value, signature);
    return true;
}

export async function signSettingsValue(key, value) {
    return sign(key, "advanced-settings-v1", value);
}

export async function verifySettingsValue(publicKey, value, signature) {
    await checkSignature(publicKey, "advanced-settings-v1", value, signature);
    return true;
}

// Decision receipts have a separate signature domain from settings and Genesis packages.
export async function signDecisionReceiptValue(key, value) {
    return sign(key, "authority-decision-receipt-v1", value);
}

export async function verifyDecisionReceiptValue(publicKey, value, signature) {
    await checkSignature(publicKey, "authority-decision-receipt-v1", value, signature);
    return true;
}

// Origin and Genome records use their own versioned signing contexts. These
// helpers do not alter Genesis manifest or lineage signature bytes.
export async function signOriginValue(key, value) {
    return sign(key, "genesis-origin-v0.1-experimental", value);
}

export async function verifyOriginValue(publicKey, value, signature) {
    await checkSignature(publicKey, "genesis-origin-v0.1-experimental", value, signature);
    return true;
}

export async function signGenomeValue(key, value) {
    return sign(key, "genesis-genome-v0.1", value);
}

export async function verifyGenomeValue(publicKey, value, signature) {
    await checkSignature(publicKey, "genesis-genome-v0.1", value, signature);
    return true;
}

// Schema is the pinned upstream draft. These keywords cover that schema. Unknown keywords fail closed.
function matches(value, schema) {
    return Object.entries(schema).every(([keyword, rule]) => {
        switch (keyword) {
            case "$schema": case "title": case "description": return true;
            case "const": return value === rule;
            case "enum": return rule.includes(value);
            case "type":
                if (rule === "object") return value !== null && typeof value === "object" && !Array.isArray(value);
                if (rule === "array") return Array.isArray(value);
                if (rule === "integer") return Number.isInteger(value);
                return typeof value === rule;
            case "required": return rule.every(key => Object.hasOwn(value, key));
            case "properties": return Object.entries(rule).every(([key, child]) => !Object.hasOwn(value, key) || matches(value[key], child));
            case "additionalProperties":
                return Object.keys(value).filter(key => !Object.hasOwn(schema.properties ?? {}, key))
                    .every(key => rule !== false && matches(value[key], rule));
            case "items": return value.every(item => matches(item, rule));
            case "propertyNames": return Object.keys(value).every(key => matches(key, rule));
            case "pattern": return new RegExp(rule, "u").test(value);
            case "uniqueItems": return new Set(value.map(canonical)).size === value.length;
            case "minLength": return [...value].length >= rule;
            case "maxLength": return [...value].length <= rule;
            case "minimum": return value >= rule;
            case "format":
                if (rule === "date-time") {
                    // The portal emits UTC timestamps using Date.toISOString().
                    return /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)
                        && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
                }
                if (rule === "uri") {
                    if (!/^[A-Za-z][A-Za-z0-9+.-]*:[A-Za-z0-9._~:/?#[\]@!$&'()*+,;=%-]*$/.test(value)
                        || /%(?![a-f\d]{2})/i.test(value)) return false;
                    try { new URL(value); return true; } catch { return false; }
                }
                return false;
            default: return false;
        }
    });
}

export function validateManifest(manifest, schema) {
    requireThat(matches(manifest, schema), "Manifest fails the Genesis schema or portal format requirements.");
    requireThat(!Object.values(manifest.extensions ?? {}).some(extension => extension.critical), "Unsupported critical extension.");
}

export async function createGateway(name, schema, parent) {
    name = name.trim();
    requireThat(name.length > 0 && [...name].length <= 200, "Enter a Hive name up to 200 characters.");
    requireThat(!parent || parent.bundle.chain.length < maxDepth, "Maximum lineage depth reached.");
    const keys = await crypto.subtle.generateKey(curve, true, ["sign", "verify"]);
    const spki = await crypto.subtle.exportKey("spki", keys.publicKey);
    const id = await digest(spki);
    const manifest = {
        protocol: "alvearium-genesis", manifestVersion: "0.1.0", id,
        created: new Date().toISOString(), revision: 1, displayName: name,
        identity: { method, subject: id }
    };
    if (parent) {
        const ancestor = parent.bundle.chain.at(-1);
        manifest.lineage = [{ relationship: "spawned-from", gateway: ancestor.manifest.id, evidence: ancestor.digest }];
    }
    validateManifest(manifest, schema);
    const manifestDigest = await digest(encoder.encode(canonical(manifest)));
    const record = {
        manifest, digest: manifestDigest, publicKey: base64(spki),
        signature: await sign(keys.privateKey, "manifest", manifestDigest)
    };
    if (parent) record.parentSignature = await sign(parent.key, "lineage", [manifest.lineage[0].evidence, manifestDigest]);
    const bundle = { profile, chain: [...(parent?.bundle.chain ?? []), record] };
    requireThat(encoder.encode(JSON.stringify(bundle, null, 2)).length <= maxFileBytes, "The public package exceeds 256 KiB.");
    await verifyBundle(bundle, schema);
    return { bundle, key: keys.privateKey };
}

export async function verifyBundle(bundle, schema) {
    requireThat(exact(bundle, "profile", "chain") && bundle.profile === profile && Array.isArray(bundle.chain)
        && bundle.chain.length > 0 && bundle.chain.length <= maxDepth, "Unsupported or malformed gateway package.");
    const seen = new Set();
    let parent;
    for (const record of bundle.chain) {
        const fields = ["manifest", "digest", "publicKey", "signature"];
        if (parent) fields.push("parentSignature");
        requireThat(exact(record, ...fields), "Malformed gateway record.");
        const { manifest } = record;
        validateManifest(manifest, schema);
        const spki = decode(record.publicKey);
        const id = await digest(spki);
        requireThat(manifest.id === id && manifest.identity?.method === method
            && manifest.identity.subject === id && !seen.has(id), "Gateway identity does not match the key or repeats in this lineage.");
        requireThat(record.digest === await digest(encoder.encode(canonical(manifest))), "Manifest digest mismatch.");
        const publicKey = await crypto.subtle.importKey("spki", spki, curve, false, ["verify"]);
        await checkSignature(publicKey, "manifest", record.digest, record.signature);
        if (parent) {
            const link = manifest.lineage?.[0];
            requireThat(manifest.lineage?.length === 1 && link.relationship === "spawned-from"
                && link.gateway === parent.record.manifest.id && link.evidence === parent.record.digest, "Lineage does not match the supplied ancestor.");
            await checkSignature(parent.publicKey, "lineage", [parent.record.digest, record.digest], record.parentSignature);
        } else requireThat(!manifest.lineage?.length, "Gateway package is missing an ancestor.");
        seen.add(id);
        parent = { record, publicKey };
    }
    return parent;
}

export async function exportKey(gateway) {
    return { profile, gateway: gateway.bundle.chain.at(-1).manifest.id,
        privateKey: base64(await crypto.subtle.exportKey("pkcs8", gateway.key)) };
}

export async function restoreKey(bundle, backup, schema) {
    const { record, publicKey } = await verifyBundle(bundle, schema);
    requireThat(exact(backup, "profile", "gateway", "privateKey") && backup.profile === profile
        && backup.gateway === record.manifest.id, "Private backup belongs to a different Hive.");
    const key = await crypto.subtle.importKey("pkcs8", decode(backup.privateKey), curve, true, ["sign"]);
    const challenge = base64(crypto.getRandomValues(new Uint8Array(32)));
    await checkSignature(publicKey, "restore", challenge, await sign(key, "restore", challenge));
    return { bundle, key };
}

const scope = "read-gateway-status";

export async function issueGrant(parent, childId, now = Date.now()) {
    const resource = parent.bundle.chain.at(-1).manifest.id;
    const claims = { subject: childId, resource, action: scope, issued: now, expires: now + 900_000 };
    return { claims, signature: await sign(parent.key, "grant", claims) };
}

export async function readStatus(grant, parent, child, schema, now = Date.now()) {
    const issuer = await verifyBundle(parent, schema);
    const holder = await verifyBundle(child.bundle, schema);
    requireThat(exact(grant, "claims", "signature"), "Malformed grant.");
    const { claims } = grant;
    requireThat(exact(claims, "subject", "resource", "action", "issued", "expires")
        && claims.subject === holder.record.manifest.id && claims.resource === issuer.record.manifest.id
        && claims.action === scope && Number.isSafeInteger(claims.issued)
        && claims.issued <= now && claims.expires === claims.issued + 900_000 && now < claims.expires,
        "Grant is unauthorised, expired, or outside its scope.");
    await checkSignature(issuer.publicKey, "grant", claims, grant.signature);
    const challenge = [claims, base64(crypto.getRandomValues(new Uint8Array(32)))];
    await checkSignature(holder.publicKey, "status request", challenge, await sign(child.key, "status request", challenge));
    return issuer.record.manifest.displayName + " · signed manifest available in this session";
}
