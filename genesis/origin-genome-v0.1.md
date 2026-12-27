# Genesis Origin and Genome v0.1 prototypes

The Genesis Gateway Manifest v0.1.0 and existing portal package remain unchanged. Origin is a detached, signed experimental sidecar. Its `cryptographicParents` field must exactly match the immediate parent in the verified Genesis package. `organisationalAffiliations` is descriptive and conveys no ownership or authority.

Five founding labels are represented: `independent`, `descendant`, `genome-template`, `adopted`, and `collectively-founded`. The portal can verify signatures from supplied Genesis packages. Genome-template, adoption and collective founding semantics have no shared registry, external consensus or independent wire-compatibility evidence yet; consumers must label these claims experimental.

Genome is a portable constitutional policy document. It carries a revision, parent Genome commitments, scope-labelled policy data, consent rules, source/version/effective-date provenance, namespaced extensions, signatures and amendment consent proofs. Critical unsupported extensions fail closed. Amendments refer to the prior Genome commitment and require individually verifiable, eligible signer consents before a new revision is produced.

Genome policy is not identity, ownership, membership authentication, a Genesis lineage edge, memory access, an executable permission or runtime enforcement. A policy constraint has no effect until a separately versioned evaluator consumes it. The prototype uses domain-separated browser P-256 signatures and verifies against supplied Genesis public packages. This is not PCP/Legatus Ed25519, network consensus or a legal record of adoption.

Run synthetic protocol tests with `node --test tests/origin-genome.test.mjs` and browser scenarios through `tests/browser/origin-genome.spec.mjs`. Existing Genesis manifests, keys and 32-record lineage profile are retained.
