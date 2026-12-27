# Protocol provenance registry v1

Generated from [the canonical machine registry](../protocols/registry-v1.json). Reviewed 2026-12-28T00:00:00.000Z.

Preserve source identity, authorship, license, notices and exact versions. References and adapters do not claim upstream authorship or grant additional reuse rights.

| Protocol | Origin and creator | Upstream repository / pin / license | Integration | Verification |
|---|---|---|---|---|
| **Genesis** | Alvearium-native protocol; upstream source is the separate Genesis repository; Derek Winer; subsequent contributors as recorded upstream | [https://github.com/DerekWiner/alvearium-genesis](https://github.com/DerekWiner/alvearium-genesis) @ `ca1466f18323546cd4fad6c674b01d48f82e23f7` — NOASSERTION; no SPDX license was reported for the repository; preserve file notices and do not infer blanket reuse permission | Browser-local implementation of the pinned Gateway Manifest v0.1.0 profile, with an unchanged upstream schema reference and offline package verification. | implemented-and-browser-tested |
| **Origin and Genome** | Alvearium-native experimental extensions to Genesis identity and governance; Alvearium contributors; proposed in ALV-ORIGIN-001 and ALV-GENOME-001 | [https://github.com/Alveari/alveari.github.io](https://github.com/Alveari/alveari.github.io) @ `2e4e115cf82d654d8144324e4eb2d25a274e5fb5` — CC0-1.0 for this website repository's material; no claim over third-party inputs | Detached signed sidecars and a separate signed Genome profile; no Genesis manifest mutation. | experimental-profile-and-browser-tests-passed |
| **Hive** | Alvearium-native chain-agnostic organisational primitive proposal, informed by but distinct from Hive.bnb; Alvearium contributors; Hive.bnb remains authored upstream by Derek Winer | [https://github.com/Alveari/alveari.github.io](https://github.com/Alveari/alveari.github.io) @ `dededb4e2369e1525ff9faaa9729d8040aee3140` — CC0-1.0 for website material<br>[https://github.com/DerekWiner/hive.bnb](https://github.com/DerekWiner/hive.bnb) @ `66d3a8652ecad49f90fc5664962f1a8111ed309d` — Custom Open Source Without Malice terms; GitHub metadata NOASSERTION; no code or prose copied | Source-provenance review followed by an independent experimental organisation schema; no upstream code or prose import. | experimental-schema-and-graph-tests-passed |
| **AAA / Agent Aware Starter** | External protocol and reference implementation by Sierra Catalina; Sierra Catalina | [https://github.com/sierracatalina/agent-aware-starter](https://github.com/sierracatalina/agent-aware-starter) @ `79dc09a76ba5f2f934e0a3df174cfccf1fbc56ed` — MIT for isolated schemas and reference validator; MIT OR Apache-2.0 for listed pair validator files and examples; see preserved LICENSING.md | Pinned AAA schemas and validator subset retained under genesis/interop/upstream/aaa with source notices. | upstream-validator-tests-and-site-fixtures-passed |
| **PCP** | External protocol and implementation by Sierra Catalina; Sierra Catalina | [https://github.com/sierracatalina/PCP](https://github.com/sierracatalina/PCP) @ `cc84982fb57c9a8f4d3a90a023fde10747a2662b` — MIT | Narrow adapter maps explicit fields and requires native PCP signer and verifier callbacks. | adapter-mapping-tests-and-pinned-upstream-ci-passed |
| **Context Layer** | External protocol and implementation by Sierra Catalina; Sierra Catalina | [https://github.com/sierracatalina/context-layer](https://github.com/sierracatalina/context-layer) @ `fdb374535bfeb44d8bb610a3dfea71cd00b27f9c` — Apache-2.0 for executable schemas, vectors and implementation; CC-BY-4.0 for prose | Narrow adapter creates payload-free context requests and accepts digest-only disclosure metadata after an injected verifier. | adapter-mapping-tests-and-pinned-upstream-ci-passed |
| **Legatus** | External protocol and reference implementation by Sierra Catalina; Sierra Catalina | [https://github.com/sierracatalina/legatus](https://github.com/sierracatalina/legatus) @ `5991f154e9ef7dc44e33e76df51094e4aee908a8` — MIT | Narrow adapter carries coordination envelopes while native moves and verification callbacks retain Legatus identity. | adapter-mapping-tests-and-pinned-upstream-ci-passed |
| **Alvearium architecture** | Native Alvearium cooperation architecture; Derek Winer; subsequent contributors as recorded upstream | [https://github.com/DerekWiner/alvearium](https://github.com/DerekWiner/alvearium) @ `356f2cce4e0ea6c4993f2107db45f6a3516744c6` — Apache-2.0; trademark terms remain separate | Canonical architecture source and relationship reference; site modules link to authoritative repositories. | repository-reviewed; individual modules have separate evidence |
| **Waggle** | Adjacent Alvearium ecosystem project; source identity remains Waggle; Derek Winer; subsequent contributors as recorded upstream | [https://github.com/DerekWiner/waggle.sol](https://github.com/DerekWiner/waggle.sol) @ `738b98added405b35dc9f4789886866a16039510` — NOASSERTION in repository metadata; no blanket reuse grant is assumed | Hive Relay is an Alvearium-facing local extension and an explicitly attributed Legatus adapter; no Waggle upstream implementation is relabelled. | local-extension-tests-passed; upstream license gap recorded |
| **Alvearium Commons** | Adjacent open-source implementation project; not a substitute for its own protocol identity; Derek Winer; subsequent contributors as recorded upstream | [https://github.com/DerekWiner/alvearium-commons](https://github.com/DerekWiner/alvearium-commons) @ `c368b01309e37e43cee784fa3610e67ef7ff2108` — MIT | Reference to existing ContextProvider and receipt interfaces; Workshop memory prototype remains separate and synthetic. | upstream repository and local prototype tests passed; adapter conformance not claimed |
| **REA** | Adjacent resource/event/agent research and implementation projects; Derek Winer; subsequent contributors as recorded upstream | [https://github.com/DerekWiner/rea-core](https://github.com/DerekWiner/rea-core) @ `03ebef70fe8f84a98d04a8c7d9b146f38c794bd1` — MIT<br>[https://github.com/DerekWiner/rea-orchestrator](https://github.com/DerekWiner/rea-orchestrator) @ `1629ea583c933c282504a671c7504687702b08f2` — MIT | Architecture mapping and possible future evidence references; no competing investigation schema is introduced. | source-reviewed; no REA adapter conformance claimed |
| **Kernel69** | Alvearium architectural proposal documented in the canonical Alvearium repository; Derek Winer; subsequent contributors as recorded upstream | [https://github.com/DerekWiner/alvearium](https://github.com/DerekWiner/alvearium) @ `356f2cce4e0ea6c4993f2107db45f6a3516744c6` — Apache-2.0 | Architecture reference only; no algorithm is imported or activated by the portal. | architecture-proposal-only |
| **Chronosphere** | Alvearium architectural proposal documented in the canonical Alvearium repository; Derek Winer; subsequent contributors as recorded upstream | [https://github.com/DerekWiner/alvearium](https://github.com/DerekWiner/alvearium) @ `356f2cce4e0ea6c4993f2107db45f6a3516744c6` — Apache-2.0 | Optional causal/time reference; no distributed clock or memory runtime is imported. | architecture-proposal; reference-slot tests only |
| **Nectar** | Alvearium architectural proposal documented in the canonical Alvearium repository; Derek Winer; subsequent contributors as recorded upstream | [https://github.com/DerekWiner/alvearium](https://github.com/DerekWiner/alvearium) @ `356f2cce4e0ea6c4993f2107db45f6a3516744c6` — Apache-2.0 | Optional future economic/resource adapter reference only. | architecture-proposal-only |

## Boundaries and extensions

### Genesis

- Implementation boundaries: No hosted gateway runtime; No autonomous activation; Current browser package depth is 32 records; Private backup remains user-controlled
- Alvearium-specific extensions: Local P-256 browser package and lineage profile; Scoped local permission workshop
- Verification evidence: [https://github.com/Alveari/alveari.github.io/pull/5](https://github.com/Alveari/alveari.github.io/pull/5), [https://github.com/Alveari/alveari.github.io/pull/7](https://github.com/Alveari/alveari.github.io/pull/7)
- Known limitations: Upstream license status requires dedicated review before reuse beyond the reviewed files and existing notices; Lineage is not organisational authority
- License notes: Upstream Genesis repository license is not declared in GitHub metadata at the reviewed source; the Alveari website repository's CC0 notice does not relicense upstream material.

### Origin and Genome

- Implementation boundaries: P-256 signatures with distinct profile contexts; Founding semantics remain experimental; No network consensus or authority by possession
- Alvearium-specific extensions: Independent, descendant, Genome-template, adopted and collectively-founded origin statements; Consent-based Genome amendment prototype
- Verification evidence: [https://github.com/Alveari/alveari.github.io/pull/7](https://github.com/Alveari/alveari.github.io/pull/7)
- Known limitations: Experimental founding pathways do not establish legal status, organisational consensus, or runtime authority
- License notes: The website repository's existing CC0 notice applies to its material; Genesis source notices and rights remain independent.

### Hive

- Implementation boundaries: Schema validation is not signature verification; No chain, treasury, token, contract, consensus or live network required
- Alvearium-specific extensions: Separate member, role, affiliation, cooperation and execution-dependency relationships
- Verification evidence: [https://github.com/Alveari/alveari.github.io/pull/9](https://github.com/Alveari/alveari.github.io/pull/9)
- Known limitations: Upstream custom license must be reviewed before any reuse; The schema grants no authority
- License notes: See each source repository's own terms. Hive.bnb custom terms remain an unresolved reuse-rights boundary.

### AAA / Agent Aware Starter

- Implementation boundaries: Discovery only; action_root is none; No callable production action
- Alvearium-specific extensions: Alvearium-specific descriptor contents only; AAA format and validator identity retained
- Verification evidence: [https://github.com/Alveari/alveari.github.io/pull/6](https://github.com/Alveari/alveari.github.io/pull/6), [https://github.com/Alveari/alveari.github.io/pull/10](https://github.com/Alveari/alveari.github.io/pull/10)
- Known limitations: Static discovery does not authenticate an agent or grant authority
- License notes: Preserve the pinned upstream LICENSE and LICENSING.md. File-specific terms differ.

### PCP

- Implementation boundaries: No production PCP issuer; No conversion of P-256 into Ed25519; Callback-backed mapping is not full native conformance
- Alvearium-specific extensions: Genesis identity and local authority proposal mapping
- Verification evidence: [https://github.com/Alveari/alveari.github.io/pull/6](https://github.com/Alveari/alveari.github.io/pull/6), [https://github.com/Alveari/alveari.github.io/pull/10](https://github.com/Alveari/alveari.github.io/pull/10)
- Known limitations: Native signer callback implementation has not been proven end-to-end
- License notes: MIT at the pinned upstream revision; retain notices for any later copied files.

### Context Layer

- Implementation boundaries: No remote retrieval; No context payload is exported; Native signatures/trust are not substituted
- Alvearium-specific extensions: Mapping from Alvearium proposal and context commitment
- Verification evidence: [https://github.com/Alveari/alveari.github.io/pull/6](https://github.com/Alveari/alveari.github.io/pull/6), [https://github.com/Alveari/alveari.github.io/pull/10](https://github.com/Alveari/alveari.github.io/pull/10)
- Known limitations: No remote policy evaluation or end-to-end context provider conformance
- License notes: Preserve upstream split license and notices.

### Legatus

- Implementation boundaries: Seven native moves are preserved; No native move is issued; Legatus coordination does not itself grant PCP authority
- Alvearium-specific extensions: Hive Relay local governance gate and durable synthetic journal
- Verification evidence: [https://github.com/Alveari/alveari.github.io/pull/6](https://github.com/Alveari/alveari.github.io/pull/6), [https://github.com/Alveari/alveari.github.io/pull/10](https://github.com/Alveari/alveari.github.io/pull/10)
- Known limitations: Not full production Legatus interoperability; PCP signatures and Alvearium P-256 remain separate
- License notes: MIT at the pinned upstream revision; preserve original names and notices.

### Alvearium architecture

- Implementation boundaries: Repository maturity varies by component; Architecture prose is not proof of operational runtime
- Alvearium-specific extensions: Modular composition and bounded cooperation architecture
- Verification evidence: [https://github.com/DerekWiner/alvearium/tree/356f2cce4e0ea6c4993f2107db45f6a3516744c6](https://github.com/DerekWiner/alvearium/tree/356f2cce4e0ea6c4993f2107db45f6a3516744c6)
- Known limitations: Do not generalize implementation maturity across all architecture components
- License notes: Apache-2.0 at the pinned revision; preserve trademark terms and third-party notices.

### Waggle

- Implementation boundaries: No live interaction endpoint; No action execution
- Alvearium-specific extensions: Local synthetic Hive Relay charter UI and journal
- Verification evidence: [https://github.com/Alveari/alveari.github.io/pull/6](https://github.com/Alveari/alveari.github.io/pull/6)
- Known limitations: Waggle upstream terms require review before code reuse
- License notes: NOASSERTION at the pinned revision. References and adapters do not imply reuse permission.

### Alvearium Commons

- Implementation boundaries: No remote memory retrieval in the Workshop; No private archive migration
- Alvearium-specific extensions: Memory Commons Workshop-facing synthetic interface in PR #5
- Verification evidence: [https://github.com/DerekWiner/alvearium-commons/tree/c368b01309e37e43cee784fa3610e67ef7ff2108](https://github.com/DerekWiner/alvearium-commons/tree/c368b01309e37e43cee784fa3610e67ef7ff2108), [https://github.com/Alveari/alveari.github.io/pull/5](https://github.com/Alveari/alveari.github.io/pull/5)
- Known limitations: No production shared memory integration
- License notes: MIT at the pinned revision; retain notices.

### REA

- Implementation boundaries: No claim that local synthetic receipts prove external truth
- Alvearium-specific extensions: Future optional adapter contracts only
- Verification evidence: [https://github.com/DerekWiner/rea-core/tree/03ebef70fe8f84a98d04a8c7d9b146f38c794bd1](https://github.com/DerekWiner/rea-core/tree/03ebef70fe8f84a98d04a8c7d9b146f38c794bd1), [https://github.com/DerekWiner/rea-orchestrator/tree/1629ea583c933c282504a671c7504687702b08f2](https://github.com/DerekWiner/rea-orchestrator/tree/1629ea583c933c282504a671c7504687702b08f2)
- Known limitations: Website mapping is not an operational REA integration
- License notes: MIT at the pinned revisions; preserve repository notices.

### Kernel69

- Implementation boundaries: No trust scoring; No autonomous spawning; No security certification
- Alvearium-specific extensions: None recorded.
- Verification evidence: [https://alveari.github.io/architecture_specs_alvearium.html](https://alveari.github.io/architecture_specs_alvearium.html)
- Known limitations: Historic claims in legacy documents may describe proposals rather than implemented behavior
- License notes: See the pinned Alvearium repository license and notices.

### Chronosphere

- Implementation boundaries: No temporal consensus; No live causal service
- Alvearium-specific extensions: Opaque causal-reference slot in Hive Relay journal
- Verification evidence: [https://github.com/Alveari/alveari.github.io/pull/6](https://github.com/Alveari/alveari.github.io/pull/6)
- Known limitations: A causal reference is not a Chronicle proof
- License notes: See the pinned Alvearium repository license and notices.

### Nectar

- Implementation boundaries: No token, chain, payment, treasury, or value-transfer operation
- Alvearium-specific extensions: None recorded.
- Verification evidence: [https://alveari.github.io/nectar_economics.html](https://alveari.github.io/nectar_economics.html)
- Known limitations: Legacy economic documents are proposals, not operational finance functionality
- License notes: See the pinned Alvearium repository license and notices.
