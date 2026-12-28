# ALV-PQC-001 — Cryptographic Evolution and Resilience

**Status:** independent research and synthetic prototype  
**Updated:** 2026-12-29  
**Scope:** no production key migration, deployment, or replacement of native protocol signatures.

## Findings

NIST finalized ML-KEM, ML-DSA, and SLH-DSA as FIPS 203, 204, and 205. ML-KEM establishes a shared secret; it is not a signature or identity format. ML-DSA and SLH-DSA are signature families. SHA-384 (FIPS 180-4) and SHA3-512 (FIPS 202) are available digest choices for new, versioned commitment profiles. They do not themselves provide identity, authorization, or key establishment.

Recent AI-assisted cryptanalysis research justifies tracking attack capability and migration readiness. It does not establish a break of the finalized NIST algorithms. NIST and the UK NCSC continue to recommend migration planning and crypto agility while distinguishing theoretical advances from practical compromise of standardized deployed algorithms. Benchmark results against reduced-round, toy, or full-strength targets must be labelled by target and evidence; “AI solved cryptography” is not a supported conclusion.

## Existing dependency and signature inventory

| Module | Current primitive / boundary | Compatibility rule |
|---|---|---|
| Genesis manifest and lineage | WebCrypto ECDSA P-256 with SHA-256; `portal-p256-spki-sha256-v1` and raw `r||s` base64url signatures; SHA-256 identifiers/commitments | Keep current profile and identifiers valid. PQ proofs are versioned sidecars or a future profile, never reinterpretations of existing signatures. |
| Authority | Genesis P-256/SHA-256 signatures and SHA-256 commitments | Preserve trusted-root, issuer and delegation semantics; algorithm selection cannot widen authority. |
| Genome | Domain-separated Genesis P-256 signatures; SHA-256 commitments | Genome policy inheritance remains independent of cryptographic algorithm choice. |
| Queen Bee | Uses Genesis identity generation and lineage; no separate signature primitive | Each child remains independently keyed. Migration/recovery evidence must preserve parent-child references and authority ceilings. |
| Memory Commons | Python `hashlib.sha256` integrity commitments; optional Genesis identity/authority references | A hash receipt is not a signature or approval. A versioned digest tuple may be added without changing old records. |
| Chronosphere / Hive Relay | SHA-256 commitments (WebCrypto or Node crypto); no independent identity signature in these local modules | Causal/history evidence may be re-committed; original signed events remain byte-for-byte attributable to their native signer. |
| PCP | Pinned upstream PCP adapter uses native Ed25519 grant format (`alg: Ed25519`, PCP key ID, native signature bytes) through upstream callbacks | Never relabel as Genesis P-256, ML-DSA, or SLH-DSA. PQ transition requires PCP-native support or an explicitly separate envelope. |
| Legatus | Pinned Legatus envelopes retain native Legatus shape and PCP principal boundary | A Legatus event signature is not a PCP grant or Genesis authority proof. Keep native verification callback. |
| Context Layer / AAA | Adapter-level mapping and validation; no local replacement signing authority asserted | Verify upstream cryptographic and licensing details against pinned source before claiming algorithm support. |

The local tree has no standalone PQC package dependency. TestLab currently uses platform WebCrypto/Node crypto plus native Genesis and injected upstream callbacks. No cryptographic primitive is implemented in this work order.

## Resilience profile proposal (experimental)

Profiles are declarative, versioned, and opt-in. A profile states algorithms, roles, criticality, acceptance rules, verification provenance, and maximum resource budgets. Unknown critical algorithms and fallback are rejected. Profile selection is bound into signed transition evidence to prevent silent downgrade.

| Profile | Proposed use | Verification rule / boundary |
|---|---|---|
| `native-compatible-v1` | Existing deployed packages and unchanged Genesis behavior | P-256/SHA-256 exactly as today. This is compatibility, not post-quantum protection. |
| `dual-attested-v0.1-experimental` | Migration receipt binding old identity to new keys | Both old-native and new PQ signature proofs verify; no “either one” fallback. Does not change Genesis manifest signature fields. If the old key is known compromised, its signature cannot establish trustworthy recovery. |
| `pqc-signature-v0.1-experimental` | New isolated synthetic identities | ML-DSA-65 required; SLH-DSA may be an additional independent proof only where an established implementation is available. All configured required proofs must validate. No current native protocol adoption is implied. |
| `dual-commitment-v0.1-experimental` | New migration and recovery receipts | Store labelled SHA-384 and SHA3-512 commitments over one canonical, domain-separated byte sequence. Verify both; do not replace legacy SHA-256 references. |
| `hybrid-kem-v0.1-research` | Future key establishment research | Use only a standardized, established hybrid construction with a specified KDF/combiner and downgrade binding. Do not concatenate secrets or invent a combiner. ML-KEM alone does not protect existing data or provide identity. |

The experimental profile schema in `../testlab/pqc/resilience-profile-v0.1.schema.json` records mandatory all-of verification and forbids fallback. It is not an upstream protocol schema.

## Migration, compromise, and historical continuity

1. Keep the existing Genesis gateway ID and signed manifest as the stable identity anchor.
2. Generate a new key pair independently and record algorithm, implementation, public key, key ID, sequence, validity window, and predecessor commitment in a versioned migration sidecar.
3. Require an old-key cross-signature **and** a new-key proof over the same canonical transition, unless the old key is considered compromised.
4. For compromised/lost old keys, require a previously committed recovery authority or a separately documented human/organizational recovery process. Do not pretend a compromised key can authenticate its own replacement.
5. Keep original signatures and evidence immutable. Add new evidence and explicit verification status; never retroactively mark old signatures PQ-secure.
6. Propagate a recovery/revocation event through descendants as a verifiable chain. Each descendant retains its identity and lineage. Effective authority is reduced by inherited ceilings; cooperation links do not create execution edges. This is local evidence propagation, not network-wide revocation.

The prototype tests an all-of transition statement and synthetic recursive recovery records. It does not define a canonical production recovery protocol.

## Privacy and resource considerations

PQC public keys, signatures, and KEM ciphertexts can be substantially larger than current P-256 material. Profiles must measure serialized package growth, CPU time, memory, and adapter compatibility at each parameter set. More algorithms in a dual proof also create more metadata (algorithm IDs, key IDs, versions, validity and verification results). Avoid exposing user identities, family topology, recovery relationships, or migration timing in public logs. Test evidence stores only sizes, durations, algorithm names and synthetic IDs; private keys and shared secrets are never serialized.

SHA-384 and SHA3-512 increase commitment size. Preserve digest algorithm identifiers in every commitment and never compare a bare digest without its algorithm/domain context.

## Runtime and verification status

Local tests use Node.js WebCrypto in Node `v26.15.0` for ML-DSA-65 and ML-KEM-768, and Node crypto for SHA-384/SHA3-512. These are platform-provided implementations, not a separately audited project dependency or proof of FIPS validation in this deployment. The Node WebCrypto ML-KEM APIs are documented as active development. SLH-DSA is not available in this local runtime; this prototype does not substitute an unreviewed implementation. The local `openssl` binary is LibreSSL and is not used for PQC.

The tests prove only local algorithm API round trips, tamper rejection, shared-secret agreement, profile downgrade rejection, and synthetic recursive recovery behavior. They do not establish formal security, independent implementation interoperability, upstream protocol conformance, secure memory erasure, FIPS validation, or production suitability.

## Isolated TestLab experiments

`testlab/pqc/registry-v1.json` defines reproducible synthetic experiments:

- signature generation / verification, tampering, key substitution, and unsupported algorithm rejection;
- ML-KEM encapsulation/decapsulation agreement, ciphertext tampering, and wrong-key failure;
- dual digest domain separation and historical digest continuity;
- migration all-of verification, sequence binding, downgrade rejection, and compromised-old-key recovery gate;
- recursive recovery across generations, descendant retention, ancestor restriction propagation, and simulated revocation;
- scale/performance sweeps reporting key/signature/ciphertext sizes and elapsed time without persisting secret material.

Suggested follow-up is independent-library interoperability and upstream-specific adapter work, with each source pin, license, test vector, algorithm capability, and trust boundary recorded first.

## Sources

- [NIST FIPS 203: ML-KEM](https://csrc.nist.gov/pubs/fips/203/final)
- [NIST FIPS 204: ML-DSA](https://nvlpubs.nist.gov/nistpubs/fips/NIST.FIPS.204.pdf)
- [NIST FIPS 205: SLH-DSA](https://nvlpubs.nist.gov/nistpubs/FIPS/NIST.FIPS.205.pdf)
- [NIST FIPS 180-4: SHA-384 family](https://csrc.nist.gov/files/pubs/fips/180-4/final/docs/fips180-4.pdf)
- [NIST FIPS 202: SHA-3](https://csrc.nist.gov/pubs/fips/202/final)
- [NIST IR 8547, transition to post-quantum cryptography](https://nvlpubs.nist.gov/nistpubs/IR/2026/NIST.IR.8547.pdf)
- [NIST statement on implications of recent cryptographic-security research](https://www.nist.gov/pqc/nist-statement-implications-recent-research-cryptographic-security)
- [UK NCSC statement on recent PQC research](https://www.ncsc.gov.uk/news/ncsc-statement-on-recent-post-quantum-cryptography-research)
- [CryptanalysisBench (NeurIPS 2026)](https://github.com/ethz-spylab/cryptanalysis-benchmark)
- [Node.js WebCrypto documentation](https://nodejs.org/api/webcrypto.html)
