# Alvearium development roadmap

**Roadmap version:** 1.7  
**Updated:** 2026-12-29  
**Continuity records:** `memory-commons/projects/index.json` and per-work-order records under `memory-commons/projects/`  
**Standing provenance policy:** [ALV-PROVENANCE-001](AGENTS.md), applied to every existing and future work order.  
**Current public checkpoints:** [open Alveari pull requests](https://github.com/Alveari/alveari.github.io/pulls)

This roadmap records intended engineering work, not implementation claims. Use each work order's linked checkpoint, exact source pins, tests and limitations. The protocol architecture remains modular, mechanism-agnostic, composable, bounded, verifiable and harness-agnostic. No central implementation or version authority is required.

## Existing work and current checkpoints

| Work order | Current checkpoint | Dependency / boundary |
|---|---|---|
| ALV-INTEROP-001 — authority, discovery and coordination scaffold | PR #1, open | Discovery declares `action_root: none`; no production actions. |
| ALV-INTEROP-002 — Settings and Queen Bee | PR #2, open | Local/synthetic authority settings and recursive planning only. |
| ALV-INTEROP-003 — authority engine and adapters | PR #3, open | Default-deny evaluator, pinned adapters and offline evidence; not live execution. |
| ALV-MEMORY-001 — Memory Commons | PR #4, open | Local-first prototype; no private archive import or agent configuration changes. |
| ALV-WORKSHOP-004 — universal Workshop and Memory Commons UI | PR #5, open | Simple, Advanced and Developer modes; preserves the browser package and 32-record Genesis package ceiling. |
| ALV-GOVERNANCE-001 — Hive Relay | PR #6, open | Legatus names and native formats retained; synthetic local coordination only. |
| ALV-ORIGIN-001 and ALV-GENOME-001 | PR #7, open | Genesis-compatible experimental sidecars and signed policies; founding semantics are not network consensus. |
| ALV-INHERITANCE-001 and ALV-MODIFIERS-001 | PR #8, open | Ancestor Genome ceilings apply conjunctively; policy presets are not compliance certifications. |
| ALV-HIVE-001 and ALV-INTEROP-004 | PR #9, open | Chain-agnostic organisation model and attributed adapters; Hive.bnb custom terms remain a reuse boundary. |
| ALV-SITE-004 and ALV-RESEARCH-001 | PR #10, open | Research/developer portal, machine catalogue, source pins and synthetic experiment records. |
| ALV-PROVENANCE-001 — standing provenance and continuity | PR #11, in progress | Canonical registry, generated documentation and Workshop attribution, roadmap and automated checks. |
| ALV-INTEROP-OURO-001 — Ouroboros and Context Layer interoperability | PR #12, research checkpoint | Context Layer reuse and interface analysis only; no Ouroboros API or implementation is assumed. See `research/interop/ouroboros-context-interoperability.md`. |
| ALV-RELEASE-001 — Consolidation and integration | [PR #13, draft; founder visual acceptance positive](https://github.com/Alveari/alveari.github.io/pull/13) | Preserves source PRs and capability matrix; hosted local, upstream and Chromium suites passed. Awaiting founder merge approval. |
| ALV-TESTLAB-001 — Disposable Hive Research Environment | [PR #14, draft](https://github.com/Alveari/alveari.github.io/pull/14) | Local JSON CLI/SDK adapter and synthetic research scenarios; Queen Bee sweep accounting includes root plus every offspring, and the pinned registry has nine definitions. No live actions, credential use, model calls or persistent private keys. |
| ALV-RELEASE-002 — Complete Workshop, TestLab and Release Readiness | [PR #14, draft](https://github.com/Alveari/alveari.github.io/pull/14) | Integrates TestLab with PR #13, verifies capability/discovery/browser parity and prepares Hermes handoff; no merge/deployment. |
| ALV-RELEASE-003 — Final Acceptance and Publication Preparation | [PR #14, draft](https://github.com/Alveari/alveari.github.io/pull/14) | Final cumulative review, TestLab contributor onboarding, Safari preview and Pages publication consequence review. No merge until founder accepts. |

All work orders above inherit the attribution rules in the root `AGENTS.md`. A separate PR and independent tests remain preferred for implementation modules, even when adjacent work orders are coordinated.

## Queued work

| Work order | Purpose | Initial boundary and sequencing |
|---|---|---|
| ALV-INTEROP-OURO-001 — Ouroboros and Context Layer interoperability | Evaluate Context Layer's existing encrypted local vault and propose reciprocal interfaces with Genesis, Memory Commons, Genome/organizational governance, PCP, AAA and Legatus. | Research-only. Prefer compatible licensed upstream modules; no private API assumptions, partnership claim, production integration or key custody. See `research/interop/ouroboros-context-interoperability.md`. |
| ALV-INTEROP-AGNTCY-001 — AGNTCY interoperability research | Investigate licensed reuse, discovery, identity, messaging and reciprocal interoperability with Alvearium. | Research only; preserve AGNTCY identity/signature/trust boundaries. No implementation in this release consolidation. See `research/interop/agntcy-research.md`. |
| ALV-PQC-001 — Cryptographic Evolution and Resilience | Research NIST post-quantum standards, AI-accelerated cryptanalysis, algorithm agility, identity-preserving migration and recursive Hive recovery; build isolated synthetic TestLab profiles and experiments. | Independent research/prototype before ALV-VAULT-001 is finalised. Preserve native protocol signatures, use established libraries, and do not migrate production keys or deploy. See `research/alv-pqc-001.md`. |
| ALV-VAULT-001 — Portable Identity Vault | Portable identity vault, credential broker, and authority-aware MCP, API and CLI adapters. | Harness-agnostic and locally testable first. Key custody remains user controlled; broker does not mint authority. Begin after identity/profile provenance and authority-envelope boundaries have been independently reviewed. |
| ALV-REALITY-001 — Umwelt | Modular reality interface for observation, evidence, simulation and feedback. | Physical execution is out of scope. Model observations and evidence with explicit provenance and epistemic status; keep sensing, simulation and feedback adapters replaceable. |
| WGL-HIVE-001 — Commercial Hive Builder | Commercial wrapper around Hive Builder with free personal/local functionality and paid hosted organisational services. | Separate commercial product work from canonical Hive protocol definitions. Keep local/free core usable; hosted service boundaries, data handling, pricing and deployment need their own design and authorisation checkpoints. |

Prepared Safari, publication and merge handoff is in [`docs/release/alv-release-003-final-acceptance.md`](docs/release/alv-release-003-final-acceptance.md). Scopes and acceptance gates for the next independent work orders are in [`docs/release/alv-release-003-work-orders.md`](docs/release/alv-release-003-work-orders.md). These are planning records only; they do not authorize implementation or external action.

ALV-RELEASE-001 consolidates existing checkpoints without closing, rewriting or deleting their PRs or branches. The proposed merge sequence and acceptance gates are recorded in the release candidate report.

## Development and release requirements

- Read the work order, `AGENTS.md`, relevant registry entries, and Memory Commons project state before implementation.
- Preserve upstream identity, creator, license, notices, pinned version and origin. Distinguish canonical Alvearium primitives, external protocols, adapters and original extensions.
- Keep experimental schemas versioned and fail closed on unknown critical fields, invalid lineage and authority widening.
- Provide positive and negative synthetic conformance fixtures. State whether evidence is structural validation, unit testing, upstream suite success, adapter mapping, browser behavior or complete native interoperability.
- Update `protocols/registry-v1.json` before updating generated docs or Workshop labels. Verify with `node scripts/generate-protocol-provenance.mjs --check`.
- Preserve the original Genesis manifest profile and user-controlled private keys. No production deployment, credential activation, unrestricted agent execution, physical execution or paid inference is implied by this roadmap.
