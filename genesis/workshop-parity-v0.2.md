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

The Advanced/Developer views change presentation only. Existing controls and cryptographic functions remain in the browser app and SDK. New experimental profiles are additive and do not change Genesis manifest or native upstream signature formats.
