# Alvearium Site

Static public website for Alvearium.

The site presents the project's architecture, prototype and long-term vision. Keep published claims aligned with the current implementation in [the main repository](https://github.com/DerekWiner/alvearium).

## Content policy

The website should distinguish:

- **Prototype** — behaviour that can be run from the current repository.
- **Specification** — documented designs that are not yet implemented.
- **Vision** — longer-term goals such as decentralised agent coordination and post-scarcity systems.

Do not describe identity verification, production sandboxing, payment processing, secure decentralised execution or cross-chain governance as operational unless there is a current implementation and evidence to support the claim.

## Deployment

This repository is configured for GitHub Pages. Check the repository's Pages settings and any configured domain before changing deployment structure.

## Maintenance

Update the homepage and linked pages together. Preserve historical manifestos, but label vision documents where they describe capabilities that are not yet implemented.

## Genesis portal

The static workshop lives at `genesis/`. From the repository root, serve it with
`python3 -m http.server 8000` and open `http://localhost:8000/genesis/`.
Use HTTPS on public hosts. Run `node --test tests/genesis.test.mjs` with
Node 22 or newer.

The portal vendors the [provisional Genesis v0.1.0 manifest schema](https://github.com/DerekWiner/alvearium-genesis/blob/ca1466f18323546cd4fad6c674b01d48f82e23f7/schemas/gateway-manifest.schema.json)
unchanged. Its validator supports the keywords in that pinned schema and uses
UTC timestamps with milliseconds in this portal profile. Other Genesis
implementations may support additional URI and date-time forms. Unknown
critical extensions are rejected for verification.

### Experimental portal format

- Packages use `alvearium-genesis-portal-v1` and carry up to 32 records in
  root-to-leaf order. A gateway URI is `urn:sha256:<lowercase hex>` over
  the DER SubjectPublicKeyInfo bytes of its Web Crypto P-256 public key.
- A record digest uses the same URI syntax over SHA-256 of the RFC 8785
  canonical manifest encoded as UTF-8. The detached ECDSA P-256/SHA-256
  signature covers the canonical array `[profile, "manifest", digest]`.
  Keys and fixed-width P1363 signatures use unpadded base64url.
- A child points to the preceding manifest ID and digest. The parent signs
  `[profile, "lineage", [parentDigest, childDigest]]`. Each child signs its own
  manifest. A child has independent key control.
- A local demonstration grants `read-gateway-status` for 15 minutes, bound to
  one issuer resource and holder. The verifier checks the resource owner's
  grant signature and a fresh proof of possession by the holder. Status and
  grants exist only in the current browser session. The demo uses the local
  clock and has no network enforcement or revocation service.
- Share the public package to enable verification. The separate unencrypted
  PKCS#8 backup is private. Restoring requires both files. The portal stores
  keys in tab memory and sends no key material or manifest data to a service.

The Genesis registry is a separate Solidity prototype. Alvearium's local
spawn runner implements bounded model jobs and receipts. Commons provides an
optional ICM context adapter. The portal reuses the Gateway Manifest schema,
and uses native Web Crypto for its experimental proofs. Discovery, live
gateway runtime interoperability, and chain integrations are outside this
workshop profile.

## Public research and developer portal

The Alveari-hosted portal presents the Alvearium protocol architecture, independent repositories and implementation maturity.

- [Public portal](https://alveari.github.io/)
- [Genesis workshop](https://alveari.github.io/genesis/)
- [For agents](https://alveari.github.io/agents/)
- [Site machine guide](https://alveari.github.io/llms.txt)
- [Genesis machine guide](https://alveari.github.io/genesis/llms.txt)
- [Research catalogue](https://alveari.github.io/research/)

Historic manifestos, specifications, whitepapers and press releases remain at their existing paths. The previous homepage is preserved at `archive/homepage-before-research-portal.html`. See the [module contribution specification](research/modules/CONTRIBUTING.md) and the [versioned catalogue](research/catalogue.json) for provenance, maturity, licensing, reproducibility and limitation requirements.


## Protocol provenance

Repository-wide attribution requirements live in [AGENTS.md](AGENTS.md). `protocols/registry-v1.json` is canonical; its human-readable documentation, architecture map and Genesis Workshop attribution data are generated with `node scripts/generate-protocol-provenance.mjs`. Run the generator with `--check` to verify checked-in outputs. The registry records exact upstream pins, licenses, integration boundaries, native extensions, evidence and limitations.
