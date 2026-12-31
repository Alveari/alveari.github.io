# Workshop functional parity matrix

This matrix records the control and API surface at the PR #4 base `e31bf3373c7339f6eb4b2b1d07a41d9f95d9c73d` and maps it to its preserved implementation and verification after the Workshop v0.2 presentation changes.

| Existing surface | Fields, operations and public entry points | Preserved path / evidence |
| --- | --- | --- |
| Genesis creation and local selector | `name`, `parent`, `active`; independent root, child creation, manifest signing, local selector update | `profile.mjs` unchanged; `portal.mjs`; `tests/genesis.test.mjs`; browser lineage tests |
| Local package lifecycle | public package download, private backup export, restore package + key, public package verify | `profile.mjs`, existing HTML IDs; Genesis regression and browser tests |
| Hive erasure | confirmation identifies Hive; removes only selected key references, local grants and authority records; descendants remain portable | `workshop.mjs`, `settings.mjs`, `portal.mjs`; erasure/restore tests |
| Authority modifier | issuer, subject, purpose, resource, action, expiry, delegation depth, parent record; verify and local revoke | `authority.mjs`, `authority.schema.json`; authority and browser tests |
| Advanced Settings | trusted root/trust action, issuer, subject, parent, purpose, resource/action scopes, three budgets, context ceilings, delegation depth, approval, expiry, issue, chain verify, revoke, unsigned PCP projection | `settings.mjs`, `advanced-settings.schema.json`, adapter; existing tests and browser settings scenarios |
| Protocol bridge | protocol/version, input JSON, integrity wrapper, unchanged export | `interop/adapters.mjs`; protocol boundary and adapter regression tests |
| Queen Bee | root, label, offspring count, editable offspring names/roles/cooperation/execution dependencies, plan validation and bounded creation | `queen-bee.mjs`; reciprocal cooperation, cycle and lineage tests |
| Pinned adapters | PCP, Context Layer, Legatus native envelopes and explicit callback boundaries | `genesis/interop/*`; upstream workflow and adapter evidence remain independently labelled |
| Authority engine | proposed action, context, trusted identity, authority, approval/context verifier callbacks, budgets, revocation, signed receipt, offline verify CLI | `authority-engine.mjs`, `bin/alv-authority.mjs`, schemas and existing tests |
| Memory Commons CLI and SDK | init/add/search/context/get/checkpoint/restore/verify; Python SDK; JSON/Markdown/SQLite FTS records | `bin/alv-memory`, `memory-commons/src`, schemas and 17 synthetic tests |
| Workshop presentation | Simple/Advanced/Developer, four editable presets plus custom, canonical field captions, searchable capability examples and custom identifiers | `workshop-presentation.mjs`, `capability-library.mjs`; Workshop browser tests |
| Experimental limits and family planner | fixed or until-revoked lifetime, separate scope/budgets/delegation/thresholds, lazy bounded family inspection | `authority-limits-v0.2-experimental.schema.json`, `family-plan.mjs`; `tests/workshop-004.test.mjs` |
| Memory Commons UI | synthetic-only membership/role, collection visibility, record kinds, review/staleness, context budget, selective search/export/verify | `memory-workshop.mjs`; no archive import or Python store connection; synthetic tests |
| Organisational blueprints | strict declarative root/Queen Bee values, signed and verified, editable application | `organisational-blueprint-v0.1.schema.json`, module and negative tests; no script execution |
| Origin pathways and Genome | independent, descendant, template, adopted and collective experimental origins; signed versioned policy, amendments, consent and provenance | `origin-genome-v0.1.md`, `origin.mjs`, `genome.mjs`, schemas; `tests/origin-genome.test.mjs`; unsupported founding paths remain experimental sidecars |
| Inherited authority and governance modifiers | ancestor constraints compose conjunctively; preset/custom policies keep identity, governance and execution authority distinct | `genome-authority.mjs`, `modifiers-v0.1.md`; inheritance and negative tests |
| Hive organisational primitive | organisation, membership, affiliation and reciprocal cooperation distinct from cryptographic lineage and execution authority | `hive/organisation.mjs`, experimental schema and docs; `tests/hive-organisation.test.mjs`; no blockchain or legal-compliance claim |
| Provenance and machine discovery | canonical source registry, generated attribution/map, root/Genesis/research/agent discovery and `action_root: none` | `protocols/registry-v1.json`, generator and discovery files; `tests/protocol-provenance.test.mjs`; imported native signatures remain distinct |
| Research catalogue | module maturity, source/licence status, reproducible synthetic experiment references | `research/catalogue.json`, schema and verifier; site/research tests |
| Ouroboros research queue | Context Layer local-vault and reciprocal-interface research preserved | PR #12 research note and roadmap; research only, no private API or integration claim |

Release consolidation check: PR #5 adds controls and presentation while PRs #6–12 add independent modules and provenance. The release integration regression exercises a synthetic Genesis → Genome inheritance → authority receipt → Memory Commons → Hive cooperation → native-format adapter-envelope → Legatus journal flow. This cross-module test is additive and does not replace each module's independent suite or establish full upstream interoperability.

The Advanced/Developer views change presentation only. Existing controls and cryptographic functions remain in the browser app and SDK. New experimental profiles are additive and do not change Genesis manifest or native upstream signature formats.
