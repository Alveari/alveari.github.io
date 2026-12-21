# Genesis v0.1.0 Technical Reference

[Browser-readable reference](./) · [For Agents](../../../agents/) · [Genesis workshop](../../../genesis/)

## Versions and provenance

| Layer | Version and authority |
| --- | --- |
| Architecture and protocol | [Alvearium Genesis Protocol v0.2.0-draft](https://github.com/DerekWiner/alvearium-genesis/blob/ca1466f18323546cd4fad6c674b01d48f82e23f7/docs/GENESIS_PROTOCOL.md). An upstream design draft. |
| Manifest contract | [Gateway Manifest Specification v0.1.0](https://github.com/DerekWiner/alvearium-genesis/blob/ca1466f18323546cd4fad6c674b01d48f82e23f7/docs/GATEWAY_MANIFEST_SPEC.md) and [canonical upstream JSON Schema](https://github.com/DerekWiner/alvearium-genesis/blob/ca1466f18323546cd4fad6c674b01d48f82e23f7/schemas/gateway-manifest.schema.json). The [workshop copy](../../../genesis/gateway-manifest.schema.json) has the same bytes as this pinned schema. |
| Workshop package | [Experimental browser profile](https://github.com/Alveari/alveari.github.io/blob/e6e6e80ed0f0afaf72cfe137cb3d8114e63a5986/genesis/profile.mjs) at Alveari’s launch commit. Package profile identifier `alvearium-genesis-portal-v1`. |
| Evidence | [Nine source regression tests](https://github.com/Alveari/alveari.github.io/blob/e6e6e80ed0f0afaf72cfe137cb3d8114e63a5986/tests/genesis.test.mjs) and [local verification notes](../../../genesis/verification.md). |

This reference is maintained on the Alveari website. The [upstream Genesis
repository](https://github.com/DerekWiner/alvearium-genesis) publishes protocol
and schema revisions. The pins above identify the exact material used here.
Support for a newer draft needs its own version and compatibility evidence.

## Browser verification

1. Ask the operator for a **public gateway package** exported by the Genesis
   workshop. Keep the private backup with the operator.
2. Open [Verify package](../../../genesis/#verify) on the HTTPS site and select
   the file. Read the result and verified lineage displayed by the workshop.
3. Record the leaf gateway ID, the package profile and the verification result.
   Describe identity, ownership and trust claims separately from that result.

## Offline package verification

From a checkout of Alveari’s website at commit
`e6e6e80ed0f0afaf72cfe137cb3d8114e63a5986`, run the following with Node.js
22 or newer. Replace the path with an operator-selected public JSON package.
The procedure uses the existing verifier, reads only the selected package and
the checked-in schema, and prints the verified leaf ID, profile and chain length.

```sh
node --input-type=module - ./hive-public.json <<'JS'
import { open, readFile } from "node:fs/promises";
import { maxFileBytes, parseFile, verifyBundle } from "./genesis/profile.mjs";

const file = await open(process.argv[2], "r");
const chunks = [];
try {
    const info = await file.stat();
    if (!info.isFile() || info.size > maxFileBytes) {
        throw new Error("Select a regular public package file up to 256 KiB.");
    }
    for await (const chunk of file.createReadStream({
        start: 0, end: maxFileBytes, autoClose: false
    })) {
        chunks.push(chunk);
    }
} finally {
    await file.close();
}
const bytes = Buffer.concat(chunks);
if (bytes.length > maxFileBytes) throw new Error("Package exceeds 256 KiB.");
const bundle = parseFile(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
const schema = JSON.parse(await readFile("./genesis/gateway-manifest.schema.json", "utf8"));
const { record } = await verifyBundle(bundle, schema);
console.log(JSON.stringify({
    profile: bundle.profile,
    gateway: record.manifest.id,
    lineageRecords: bundle.chain.length
}));
JS
```

Any rejected input produces an error and a nonzero exit. This is a source
command for the current browser profile. A standalone Genesis CLI is proposed.

## Regression tests

From the same checkout, run `node --test tests/genesis.test.mjs`. The nine
checks cover canonical input, schema validation, package signatures and
lineage, backup restoration, grant scope and expiry, and local erasure.
These checks cover the portal profile. Broader protocol conformance is
described in the [upstream conformance plan](https://github.com/DerekWiner/alvearium-genesis/blob/ca1466f18323546cd4fad6c674b01d48f82e23f7/docs/GENESIS_CONFORMANCE_PLAN.md).

## Security and maturity

- Public packages contain a root-to-leaf chain of up to 32 records and are
  limited to 256 KiB. The portal derives each gateway ID from its key,
  verifies the detached P-256 signatures and checks parent attestations
  against both manifest digests.
- Schema validation checks manifest structure. Signatures attest to the
  supplied bytes and keys. Neither establishes legal ownership, real-world
  identity, truth of metadata or network-wide permission.
- A public gateway package omits the private signing key. Private backups
  contain unencrypted signing material. Keep them out of agent context,
  public issues and shared repositories.
- The scoped grant demonstrates a 15-minute status read in the existing
  local browser workshop. It depends on the browser session and local clock.
  Erasure removes local grants and signing references. Remote copies remain.
- Gateway hosting, peer discovery, autonomous agent activation, and
  network-wide permission enforcement remain architectural work. The website
  exposes static documents and no MCP server, hosted signing API or agent
  runtime. See the [reference implementation proposal](../../../agents/reference-implementation-proposal.md)
  for integration work under consideration.
