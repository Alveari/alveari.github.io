# Architecture protocol map v1

Generated from [the canonical protocol provenance registry](../protocols/registry-v1.json). The map distinguishes native primitives and extensions from external protocols and adjacent repositories.

## Native Alvearium protocols and extensions

- **Genesis** — Browser-local implementation of the pinned Gateway Manifest v0.1.0 profile, with an unchanged upstream schema reference and offline package verification. Verification: implemented-and-browser-tested.
- **Origin and Genome** — Detached signed sidecars and a separate signed Genome profile; no Genesis manifest mutation. Verification: experimental-profile-and-browser-tests-passed.
- **Hive** — Source-provenance review followed by an independent experimental organisation schema; no upstream code or prose import. Verification: experimental-schema-and-graph-tests-passed.
- **Alvearium architecture** — Canonical architecture source and relationship reference; site modules link to authoritative repositories. Verification: repository-reviewed; individual modules have separate evidence.

## External and adjacent protocols

- **AAA / Agent Aware Starter** — Pinned AAA schemas and validator subset retained under genesis/interop/upstream/aaa with source notices. Verification: upstream-validator-tests-and-site-fixtures-passed.
- **PCP** — Narrow adapter maps explicit fields and requires native PCP signer and verifier callbacks. Verification: adapter-mapping-tests-and-pinned-upstream-ci-passed.
- **Context Layer** — Narrow adapter creates payload-free context requests and accepts digest-only disclosure metadata after an injected verifier. Verification: adapter-mapping-tests-and-pinned-upstream-ci-passed.
- **Legatus** — Narrow adapter carries coordination envelopes while native moves and verification callbacks retain Legatus identity. Verification: adapter-mapping-tests-and-pinned-upstream-ci-passed.
- **Waggle** — Hive Relay is an Alvearium-facing local extension and an explicitly attributed Legatus adapter; no Waggle upstream implementation is relabelled. Verification: local-extension-tests-passed; upstream license gap recorded.
- **Alvearium Commons** — Reference to existing ContextProvider and receipt interfaces; Workshop memory prototype remains separate and synthetic. Verification: upstream repository and local prototype tests passed; adapter conformance not claimed.
- **REA** — Architecture mapping and possible future evidence references; no competing investigation schema is introduced. Verification: source-reviewed; no REA adapter conformance claimed.
- **Kernel69** — Architecture reference only; no algorithm is imported or activated by the portal. Verification: architecture-proposal-only.
- **Chronosphere** — Optional causal/time reference; no distributed clock or memory runtime is imported. Verification: architecture-proposal; reference-slot tests only.
- **Nectar** — Optional future economic/resource adapter reference only. Verification: architecture-proposal-only.

No external protocol is renamed as Alvearium work. See [full provenance, licenses, pins and limitations](../docs/protocol-provenance.generated.md).
