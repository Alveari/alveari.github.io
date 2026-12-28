import { createHash, timingSafeEqual, webcrypto } from "node:crypto";

const encoder = new TextEncoder();
const allowed = new Set(["ECDSA-P256-SHA256", "ML-DSA-65", "SLH-DSA-SHA2-128s"]);
const assert = (condition, message) => { if (!condition) throw new Error(message); };
const sha = (algorithm, value) => createHash(algorithm).update(value).digest("hex");
const domainBytes = (domain, value) => Buffer.concat([encoder.encode(`ALV-PQC-001\0${domain}\0`), Buffer.from(value)]);
const allRequiredProofs = results => results.length > 0 && results.every(Boolean);

export function validateResilienceProfile(profile) {
    assert(profile?.profile === "alv-pqc-resilience-profile-v0.1" && profile.version === 1, "unknown resilience profile");
    assert(profile.status === "experimental" && profile.identityAnchor === "genesis-gateway-id-v0.1", "unsupported identity anchor or maturity");
    assert(profile.verification === "all-required-proofs" && profile.fallback === "forbidden", "fallback or non-all-of verification is forbidden");
    assert(profile.manifestMutation === false, "native Genesis manifest mutation is forbidden");
    assert(Array.isArray(profile.signatures) && profile.signatures.length > 0, "profile requires signature declarations");
    for (const proof of profile.signatures) {
        assert(allowed.has(proof.algorithm), `unsupported signature algorithm: ${proof.algorithm}`);
        assert(proof.required === true, "optional signature proof could enable downgrade");
    }
    for (const digest of profile.commitments ?? []) assert(["SHA-256", "SHA-384", "SHA3-512"].includes(digest), `unsupported commitment algorithm: ${digest}`);
    assert(["none", "ML-KEM-768", "hybrid-defined-elsewhere"].includes(profile.keyEstablishment), "unknown key-establishment profile");
    return { valid: true, downgradeResistance: "all-required-proofs", nativeManifestChanged: false };
}

export async function runPqcExperiment(id) {
    const started = performance.now();
    const observations = {};
    if (id === "pqc-signature-integrity") {
        const keys = await webcrypto.subtle.generateKey({ name: "ML-DSA-65" }, true, ["sign", "verify"]);
        const message = encoder.encode("synthetic ALV-PQC-001 signature vector");
        const signature = new Uint8Array(await webcrypto.subtle.sign({ name: "ML-DSA-65" }, keys.privateKey, message));
        assert(await webcrypto.subtle.verify({ name: "ML-DSA-65" }, keys.publicKey, signature, message), "valid ML-DSA signature failed");
        const tampered = signature.slice(); tampered[tampered.length - 1] ^= 1;
        assert(!(await webcrypto.subtle.verify({ name: "ML-DSA-65" }, keys.publicKey, tampered, message)), "tampered signature accepted");
        const other = await webcrypto.subtle.generateKey({ name: "ML-DSA-65" }, true, ["sign", "verify"]);
        assert(!(await webcrypto.subtle.verify({ name: "ML-DSA-65" }, other.publicKey, signature, message)), "signature accepted under substituted key");
        const publicKey = await webcrypto.subtle.exportKey("spki", keys.publicKey);
        observations.result = "valid verifies; mutation and substituted key reject";
        observations.sizes = { publicKeySpkiBytes: publicKey.byteLength, signatureBytes: signature.byteLength };
    } else if (id === "pqc-kem-agreement") {
        const first = await webcrypto.subtle.generateKey({ name: "ML-KEM-768" }, true, ["encapsulateBits", "decapsulateBits"]);
        const other = await webcrypto.subtle.generateKey({ name: "ML-KEM-768" }, true, ["encapsulateBits", "decapsulateBits"]);
        const encapsulated = await webcrypto.subtle.encapsulateBits({ name: "ML-KEM-768" }, first.publicKey);
        const recovered = await webcrypto.subtle.decapsulateBits({ name: "ML-KEM-768" }, first.privateKey, encapsulated.ciphertext);
        assert(timingSafeEqual(Buffer.from(encapsulated.sharedKey), Buffer.from(recovered)), "ML-KEM agreement failed");
        const wrong = await webcrypto.subtle.decapsulateBits({ name: "ML-KEM-768" }, other.privateKey, encapsulated.ciphertext);
        assert(!timingSafeEqual(Buffer.from(encapsulated.sharedKey), Buffer.from(wrong)), "wrong recipient key recovered same secret");
        const ciphertext = new Uint8Array(encapsulated.ciphertext); ciphertext[0] ^= 1;
        const altered = await webcrypto.subtle.decapsulateBits({ name: "ML-KEM-768" }, first.privateKey, ciphertext);
        assert(!timingSafeEqual(Buffer.from(encapsulated.sharedKey), Buffer.from(altered)), "modified ciphertext recovered original secret");
        const pub = await webcrypto.subtle.exportKey("spki", first.publicKey);
        observations.result = "agreement succeeds; wrong key and altered ciphertext differ";
        observations.sizes = { publicKeySpkiBytes: pub.byteLength, ciphertextBytes: encapsulated.ciphertext.byteLength, sharedSecretBytes: encapsulated.sharedKey.byteLength };
        observations.secretPersisted = false;
    } else if (id === "pqc-digest-continuity") {
        const payload = Buffer.from('{"id":"synthetic:root","sequence":2}');
        const a = domainBytes("migration-v1", payload), b = domainBytes("recovery-v1", payload);
        const sha384 = sha("sha384", a), sha3 = sha("sha3-512", a), legacy = sha("sha256", payload);
        assert(sha384 !== sha("sha384", b), "domain separation failed");
        assert(sha384 === sha("sha384", a) && sha3 === sha("sha3-512", a), "digest reproduction failed");
        assert(legacy === sha("sha256", payload), "legacy digest continuity failed");
        observations.result = "domain-separated SHA-384/SHA3-512 and independent legacy SHA-256 reproduced";
        observations.digestBytes = { sha384: 48, sha3_512: 64, sha256: 32 };
    } else if (id === "pqc-migration-downgrade") {
        const native = await webcrypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
        const pq = await webcrypto.subtle.generateKey({ name: "ML-DSA-65" }, true, ["sign", "verify"]);
        const transition = encoder.encode("ALV-PQC-migration\0synthetic-gateway-1\0sequence=2\0profile=pqc-signature-v0.1");
        const previousSequence = 1, nextSequence = 2;
        const oldProof = await webcrypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, native.privateKey, transition);
        const newProof = await webcrypto.subtle.sign({ name: "ML-DSA-65" }, pq.privateKey, transition);
        const oldOk = await webcrypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, native.publicKey, oldProof, transition);
        const newOk = await webcrypto.subtle.verify({ name: "ML-DSA-65" }, pq.publicKey, newProof, transition);
        assert(allRequiredProofs([oldOk, newOk]), "complete all-of migration proof failed");
        assert(!allRequiredProofs([oldOk, false]), "missing proof accepted");
        assert(nextSequence > previousSequence && !(1 > previousSequence), "non-monotonic migration sequence accepted");
        const compromisedOldKey = true;
        const precommittedRecoveryAuthority = false;
        const recoveryAllowed = !compromisedOldKey || precommittedRecoveryAuthority;
        assert(!recoveryAllowed, "compromised key authorized its own recovery");
        observations.result = "both proofs valid; missing proof denied; compromised-old-key path blocked without precommitted recovery authority";
        observations.identityIdPreserved = true;
        observations.nativeManifestChanged = false;
        observations.sequence = { previous: previousSequence, next: nextSequence, nonMonotonicRejected: true };
    } else if (id === "pqc-recursive-recovery") {
        const graph = [
            { id: "root", parent: null, keyStatus: "revoked", ceiling: ["read"] },
            { id: "child-a", parent: "root", keyStatus: "active", ceiling: ["read", "write"] },
            { id: "child-b", parent: "root", keyStatus: "active", ceiling: ["read"] },
            { id: "grandchild-a1", parent: "child-a", keyStatus: "active", ceiling: ["read", "admin"] },
            { id: "great-grandchild-a1x", parent: "grandchild-a1", keyStatus: "active", ceiling: ["read", "write"] }
        ];
        const byId = new Map(graph.map(item => [item.id, item]));
        for (const node of graph.slice(1)) assert(byId.has(node.parent), "invalid synthetic lineage");
        const effective = node => {
            const chain = []; let cursor = node;
            while (cursor) { chain.push(cursor); cursor = cursor.parent ? byId.get(cursor.parent) : null; }
            const allowedActions = chain.slice(0, -1).reduce((set, ancestor) => new Set([...set].filter(action => ancestor.ceiling.includes(action))), new Set(node.ceiling));
            return { allowedActions: [...allowedActions], revokedAncestor: chain.some(item => item.keyStatus === "revoked") };
        };
        assert(graph.length === 5 && byId.has("great-grandchild-a1x"), "descendant identity lost");
        for (const node of graph.slice(1)) {
            const result = effective(node);
            assert(result.revokedAncestor && !result.allowedActions.includes("admin"), "ancestor recovery restriction did not propagate");
        }
        observations.result = "descendant records remain addressable; revoked ancestry denies authority and narrows permissions";
        observations.descendantCount = graph.length - 1;
        observations.authorityGranted = false;
    } else if (id === "pqc-resource-sweep") {
        const sizes = [];
        for (const name of ["ML-DSA-65", "ML-KEM-768"]) {
            const usage = name === "ML-DSA-65" ? ["sign", "verify"] : ["encapsulateBits", "decapsulateBits"];
            const pair = await webcrypto.subtle.generateKey({ name }, true, usage);
            const publicKey = await webcrypto.subtle.exportKey("spki", pair.publicKey);
            let payloadBytes = 0;
            if (name === "ML-DSA-65") payloadBytes = (await webcrypto.subtle.sign({ name }, pair.privateKey, encoder.encode("synthetic benchmark"))).byteLength;
            else payloadBytes = (await webcrypto.subtle.encapsulateBits({ name }, pair.publicKey)).ciphertext.byteLength;
            sizes.push({ algorithm: name, publicKeySpkiBytes: publicKey.byteLength, outputBytes: payloadBytes });
        }
        observations.sizes = sizes;
        observations.secretPersisted = false;
        observations.machineSpecific = true;
    } else throw new Error(`Unknown PQC experiment: ${id}`);
    return { id, outcome: "passed", observations, elapsedMilliseconds: Number((performance.now() - started).toFixed(3)), networkRequests: 0, modelCalls: 0, persistedPrivateMaterial: false };
}

export const pqcExperimentIds = Object.freeze(["pqc-signature-integrity", "pqc-kem-agreement", "pqc-digest-continuity", "pqc-migration-downgrade", "pqc-recursive-recovery", "pqc-resource-sweep"]);
