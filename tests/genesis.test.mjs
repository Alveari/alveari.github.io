import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
    canonical, parseFile, createGateway, verifyBundle, exportKey, restoreKey, issueGrant, readStatus, validateManifest
} from "../genesis/profile.mjs";

const schema = JSON.parse(await readFile(new URL("../genesis/gateway-manifest.schema.json", import.meta.url)));

test("canonical JSON sorts object keys and rejects duplicate members and invalid Unicode", () => {
    assert.equal(canonical(parseFile('{"2":0,"10":0,"a":[{"y":2,"x":1}]}')), '{"10":0,"2":0,"a":[{"x":1,"y":2}]}');
    assert.throws(() => parseFile(String.raw`{"nested":[{"x":1,"\u0078":2}]}`), /duplicate/);
    assert.throws(() => parseFile(String.raw`{"x":"\ud800"}`), /surrogate/);
    assert.throws(() => parseFile('{"x":1e400}'), /number/);
    assert.throws(() => parseFile('{"x":}'), SyntaxError);
});

test("validates generated manifests and rejects malformed schema fields", async () => {
    const root = await createGateway("Root", schema);
    const { manifest } = root.bundle.chain[0];
    validateManifest(manifest, schema);
    for (const patch of [
        { id: "relative/path" }, { manifestVersion: "2.0" }, { owner: manifest.id },
        { created: "2026-02-30T00:00:00.000Z" }, { revision: 0 },
        { lineage: [{ relationship: "owns", gateway: manifest.id }] },
        { extensions: { "urn:example:critical": { critical: true, value: true } } }
    ]) assert.throws(() => validateManifest({ ...manifest, ...patch }, schema));
    assert.doesNotThrow(() => validateManifest({
        ...manifest, extensions: { "urn:example:optional": { critical: false, value: true } }
    }, schema));
});

test("roots are independent and a portable package verifies every ancestor", async () => {
    const root = await createGateway("Root", schema);
    const peer = await createGateway("Peer", schema);
    const child = await createGateway("Child", schema, root);
    const grandchild = await createGateway("Grandchild", schema, child);
    const copy = parseFile(JSON.stringify(grandchild.bundle, null, 2));
    assert.equal(new Set([...copy.chain, ...peer.bundle.chain].map(({ manifest }) => manifest.id)).size, 4);
    assert.equal((await verifyBundle(copy, schema)).record.manifest.displayName, "Grandchild");
    assert.ok(!JSON.stringify(copy).includes("privateKey"));
    const invalid = structuredClone(copy);
    invalid.chain[1].manifest.displayName = "Replaced";
    await assert.rejects(verifyBundle(invalid, schema), /digest/);
    await assert.rejects(verifyBundle({ ...copy, chain: [copy.chain[1]] }, schema));
    const forged = structuredClone(copy);
    forged.chain[1].parentSignature = forged.chain[0].signature;
    await assert.rejects(verifyBundle(forged, schema), /lineage signature/);
    const substituted = structuredClone(copy);
    substituted.chain[0].publicKey = peer.bundle.chain[0].publicKey;
    await assert.rejects(verifyBundle(substituted, schema), /identity/);
});

test("a matching private backup restores signing across sessions", async () => {
    const root = await createGateway("Root", schema);
    const backup = await exportKey(root);
    const restored = await restoreKey(parseFile(JSON.stringify(root.bundle)), parseFile(JSON.stringify(backup)), schema);
    await verifyBundle((await createGateway("Child", schema, restored)).bundle, schema);
    const other = await createGateway("Other", schema);
    await assert.rejects(restoreKey(other.bundle, backup, schema), /different Hive/);
    const otherBackup = await exportKey(other);
    await assert.rejects(restoreKey(root.bundle, { ...otherBackup, gateway: backup.gateway }, schema), /restore signature/);
});

test("lineage grants no authority and a grant binds action, holder, resource, signature and expiry", async () => {
    const root = await createGateway("Root", schema);
    const child = await createGateway("Child", schema, root);
    const sibling = await createGateway("Sibling", schema, root);
    const now = 1_000_000;
    const grant = await issueGrant(root, child.bundle.chain.at(-1).manifest.id, now);
    await assert.rejects(readStatus(null, root.bundle, child, schema, now), /grant/i);
    assert.match(await readStatus(grant, root.bundle, child, schema, now), /^Root/);
    await assert.rejects(readStatus(grant, root.bundle, sibling, schema, now), /unauthorised/);
    await assert.rejects(readStatus(grant, sibling.bundle, child, schema, now), /unauthorised/);
    await assert.rejects(readStatus(grant, root.bundle, child, schema, grant.claims.expires), /expired/);
    await assert.rejects(readStatus(grant, root.bundle, child, schema, now - 1), /unauthorised/);
    await assert.rejects(readStatus({ ...grant, claims: { ...grant.claims, action: "write" } }, root.bundle, child, schema, now), /scope/);
    await assert.rejects(readStatus({ ...grant, signature: child.bundle.chain.at(-1).signature }, root.bundle, child, schema, now), /grant signature/);
    await assert.rejects(readStatus(grant, root.bundle, { ...child, key: sibling.key }, schema, now), /status request signature/);
});
