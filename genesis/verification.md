# Genesis verification notes

[Genesis workshop](./) · [Workshop guide](index.html.md) · [Discovery index](llms.txt)

## What the browser verifies

| Evidence | Verification boundary |
| --- | --- |
| Manifest | The pinned provisional JSON Schema and supported portal formats are checked. The verifier derives the digest of the canonical manifest and checks its detached signature. |
| Gateway identity | The gateway ID contains the SHA-256 digest of the P-256 public key encoded as DER SubjectPublicKeyInfo. A valid signature establishes control of the corresponding private key at signing time. |
| Lineage | Each parent signs the pair of canonical parent and child manifest digests. The child signs its own manifest. Verification walks the supplied chain to its root. Lineage records an attested origin and carries no inherited authority. |
| Local permission | A signed, 15-minute grant names the holder, resource and status-read action. The local demo checks the grant and fresh proof of holder key possession. Execution depends on the session and local clock. |
| Erasure and restoration | Erasure removes a local Hive, its key references and associated grants. Descendants keep their signatures and ancestry. A matching public package and private backup restore signing control. Erased grants stay removed. |

Native Web Crypto provides ECDSA P-256 with SHA-256. The detached envelope,
identifier format and scoped grant are experimental portal formats. See the
[source profile](https://github.com/DerekWiner/alvearium-site/blob/a70cfab0f69f9affaf70d7b6636ae0e8c9d5885d/genesis/profile.mjs)
and [upstream manifest specification](https://github.com/DerekWiner/alvearium-genesis/blob/main/docs/GATEWAY_MANIFEST_SPEC.md).

## Founder acceptance

The founder reported successful cross-device Hive verification between a
phone and a Mac. This manual acceptance result applies to the existing
workshop. Verification on the organisation's Pages origin remains a separate
deployment check.

## Reproduce the checks

Run `node --test tests/genesis.test.mjs` from the site repository with Node.js
22 or newer. The nine tests cover canonical input, manifest validation,
lineage, signing-key restore, grant scope and expiry, and local erasure.
Signed records establish correspondence between the supplied bytes and their
keys. Ownership, a person's real-world identity and truth of the manifest's
claims require separate evidence.

The workshop creates data in browser memory. A public package can be shared
for verification. An exported private PKCS#8 backup is unencrypted and
belongs in private storage. Local erasure has no effect on remote copies.
Browser memory destruction is outside the feature's guarantees.

## Implementation maturity

The browser workshop and its local grant demonstration are experimental.
The [Genesis protocol](https://github.com/DerekWiner/alvearium-genesis/blob/main/docs/GENESIS_PROTOCOL.md)
is a draft. A separate Solidity registry is a prototype. Autonomous agent
activation, gateway hosting, network discovery and network-wide authority
enforcement remain outside the workshop’s scope. The
[Architecture of Cooperation dossier](../dossier/) records wider architecture
and implementation evidence at their respective maturity levels.
