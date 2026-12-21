import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
    canonical, parseFile, createGateway, verifyBundle, exportKey, restoreKey, issueGrant, readStatus, validateManifest
} from "../genesis/profile.mjs";
import { eraseHive } from "../genesis/workshop.mjs";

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

function hiveId(hive) {
    return hive.bundle.chain.at(-1).manifest.id;
}

test("erasure drops only the selected workshop Hive and its signing key reference", async () => {
    const selected = await createGateway("Selected", schema);
    const other = await createGateway("Independent", schema);
    const hives = new Map([[hiveId(selected), selected], [hiveId(other), other]]);
    assert.equal(eraseHive(hives, new Map(), hiveId(selected)), true);
    assert.equal(hives.get(hiveId(selected)), undefined);
    assert.deepEqual([...hives.values()], [other]);
    assert.equal(eraseHive(hives, new Map(), hiveId(selected)), false);
});

test("descendant Hives retain their keys and signed lineage after ancestor erasure", async () => {
    const root = await createGateway("Root", schema);
    const child = await createGateway("Child", schema, root);
    const grandchild = await createGateway("Grandchild", schema, child);
    const hives = new Map([root, child, grandchild].map(hive => [hiveId(hive), hive]));
    eraseHive(hives, new Map(), hiveId(root));
    for (const descendant of [child, grandchild]) {
        const retained = hives.get(hiveId(descendant));
        assert.equal(retained.key, descendant.key);
        assert.equal(retained.bundle.chain[0].manifest.id, hiveId(root));
        await verifyBundle(retained.bundle, schema);
    }
    const branch = await createGateway("New branch", schema, hives.get(hiveId(child)));
    await verifyBundle(branch.bundle, schema);
});

test("erasure deletes incoming and outgoing grants and retains unrelated local grants", async () => {
    const root = await createGateway("Root", schema);
    const selected = await createGateway("Selected", schema, root);
    const child = await createGateway("Child", schema, selected);
    const peer = await createGateway("Peer", schema, root);
    const hives = new Map([root, selected, child, peer].map(hive => [hiveId(hive), hive]));
    const incoming = await issueGrant(root, hiveId(selected));
    const outgoing = await issueGrant(selected, hiveId(child));
    const unrelated = await issueGrant(root, hiveId(peer));
    const grants = new Map([[hiveId(selected), incoming], [hiveId(child), outgoing], [hiveId(peer), unrelated]]);

    eraseHive(hives, grants, hiveId(selected));

    assert.deepEqual([...grants], [[hiveId(peer), unrelated]]);
    assert.match(await readStatus(grants.get(hiveId(peer)), root.bundle, peer, schema), /^Root/);
    await assert.rejects(readStatus(grants.get(hiveId(child)), selected.bundle, child, schema), /grant/i);
});

test("an existing backup restores an erased Hive without restoring its local grants", async () => {
    const original = await createGateway("Original", schema);
    const child = await createGateway("Child", schema, original);
    const id = hiveId(original);
    const publicFile = JSON.stringify(original.bundle);
    const privateFile = JSON.stringify(await exportKey(original));
    const hives = new Map([[id, original], [hiveId(child), child]]);
    const grants = new Map([[hiveId(child), await issueGrant(original, hiveId(child))]]);

    eraseHive(hives, grants, id);
    const restored = await restoreKey(parseFile(publicFile), parseFile(privateFile), schema);
    hives.set(hiveId(restored), restored);

    assert.equal(hiveId(restored), id);
    assert.notEqual(restored.key, original.key);
    assert.equal(hives.get(hiveId(child)), child);
    assert.equal(grants.size, 0);
    const newChild = await createGateway("New Child", schema, restored);
    await verifyBundle(newChild.bundle, schema);
});
