# ALV-RELEASE-001 — Consolidated release candidate

**State:** isolated draft release candidate; not merged or deployed.  
**Source checkpoints:** Alveari/alveari.github.io PRs #1–#12, with their recorded head commits in `memory-commons/projects/index.json`.  
**Purpose:** combine preserved capabilities for independent review while leaving every source PR and branch available for rollback and attribution history.

## Dependency map and proposed merge sequence

The existing graph is `#1 → #2 → #3 → #4`; PRs #5 and #6 both start at #4. PRs #7 and #9 branch from #6; #8 follows #7; #10 follows #8; #11 follows #10; #12 follows #11. PR #9 is a sibling of #7 and has a small documentation overlap with #11.

Proposed integration order for review is **#1, #2, #3, #4, then #5 and #6, then #9 and #7, then #8, #10, #11, #12**, followed by this candidate. #5/#6 and #9/#7 are sibling checkpoints; their relative order is not semantically required, but combined verification is required after both. This sequence is a recommendation for later human-controlled merges, not an instruction to merge the source PRs.

Conflict resolutions in this candidate:

- PR #5 Workshop and Memory Commons changes were combined with the later Origin/Genome and provenance changes in the seven shared Workshop/SDK/discovery files. Their distinct exports, UI sections, fields and documentation were retained.
- PR #9 Hive documentation and machine-discovery sections were retained alongside Workshop and provenance sections. Its older standalone attribution artifact was not copied over the later generated canonical registry artifact from PR #11; the Hive primitive, schema, module, docs and tests were retained.
- The PR #9 test assertion was made case-insensitive for the registry's correctly capitalized `Custom` label. This changes only assertion robustness, not product behavior.
- `ROADMAP.md`'s queued-work table had a row before the header. The table is normalized without dropping Ouroboros, Vault, Umwelt or Commercial Hive Builder.

## Capability preservation

The complete control/API inventory is in [Workshop functional parity matrix](../../genesis/workshop-parity-v0.2.md). It maps PR #4 capabilities to their implementations and then adds all subsequent surfaces. The following high-level groups remain present:

| Group | Preserved capabilities | Independent evidence |
|---|---|---|
| Genesis and authority | Local identities, signed manifests, portable public/private package operations, local erasure, scoped grants, expiry/revocation, bounded settings, verification and receipts | Genesis, settings, authority, adapter and browser suites |
| Workshop | Simple/Advanced/Developer; four editable presets and custom; issuer/subject/root/parent, purpose/resource/action/invocation/context/receipt/disclosure/expiry/approval/delegation controls; searchable examples plus custom identifiers | Workshop parity and browser tests |
| Recursive organisation | Queen Bee lazy planning, editable offspring, lineage vs cooperation, blueprints, Origin sidecars, Genome signing/amendment/consent, inherited attenuation, governance modifiers and Hive affiliation | Workshop, recursive, origin, Genome, inheritance, modifier and Hive suites |
| Memory Commons | SQLite FTS/local Python SDK+CLI, portable records, scoped retrieval, synthetic UI/membership/collections, budgets/staleness, exports/checkpoints/recovery | 17 Python tests plus Node Workshop/integration coverage |
| Governance and external protocols | Seven Legatus native moves, durable Hive Relay journal; PCP, Context Layer, Legatus, AAA and provenance records preserve native formats/names and adapter boundaries | Hive Relay, protocol adapter, AAA and pinned upstream workflow evidence (reported separately) |
| Discovery and research | Root/Genesis/research/agent llms, `action_root: none`, canonical provenance generator, research catalogue and reproducibility metadata | Provenance, site/research, schema and generated-artifact checks |

No research-only work order in this candidate is presented as implemented functionality.

## Integrated verification

The new deterministic synthetic integration scenario covers Genesis root/child identity, Queen Bee family path, signed Genome constraints, descendant attenuation, Advanced Settings and Memory principal binding, Memory retrieval, default-deny authority evaluation and receipt, Hive membership and reciprocal cooperation, an injected native-format PCP grant, a Context Layer request without raw payload, and Legatus handoff evidence. A positive imported observation remains non-authoritative. Module tests continue to run separately before this combined scenario.

### Local evidence recorded during candidate construction

- Node suite after PR #5/#9 reconciliation: **80/80 passed**.
- Python Memory Commons suite: **17/17 passed**.
- Provenance generator `--check`: passed; four generated artifacts matched 14 registry entries.
- JSON parse: 47 files passed before the final roadmap/index edits; rerun is required for this candidate.
- Changed JavaScript syntax checks: passed before the release integration test was added.
- New integrated scenario: **1/1 passed**. Full Node suite, schemas, links and provenance checks must be rerun on the final candidate commit.
- Local browser execution is not available in this environment. The repository's hosted Chromium acceptance workflow is the required automated browser evidence; visual founder Safari acceptance remains a manual check.

Upstream workflow results are not equivalent to full adapter conformance. Report separately: schema validation, local adapter behavior, upstream suite result, browser behavior, and end-to-end native interoperability. An injected verifier callback or structurally valid envelope is not proof of a live native trust chain.

## Provenance and source boundaries

Root `AGENTS.md`, `protocols/registry-v1.json`, generated provenance references and `genesis/workshop-parity-v0.2.md` remain authoritative. External Legatus, PCP, Context Layer, AAA, and any future AGNTCY protocols retain upstream names and formats. Genesis P-256 signatures are never relabeled as upstream Ed25519/VC/DID proofs. The new AGNTCY item is documentation-only research, with audit-point commits clearly distinguished from dependency pins.

## Remaining limitations

- Hosted CI must complete against the pushed candidate; local shell networking prevented a normal Git clone. This candidate was assembled in a separate filesystem snapshot and needs a GitHub API-created branch/commit with parent PR #12 before the draft PR can be opened.
- Chromium browser CI is not a substitute for final Safari/device visual acceptance.
- Full external adapter interoperability, remote identity trust, distributed revocation, live Directory/SLIM services and production agent execution are not established.
- Memory Workshop UI is synthetic and does not connect to the SQLite store; no private archives or credentials were imported.
- Experimental Origin/Genome, Hive organisation and until-revoked authority profiles remain versioned proposals/prototypes, not network consensus or legal compliance determinations.
- Original source PRs remain open and should not be closed/deleted as part of this release-candidate review.

## Founder acceptance checklist

- [ ] Review the integrated capability matrix and diff; confirm no Workshop control or experimental option is lost.
- [ ] Inspect hosted module, negative/security, schema, upstream and Chromium workflow evidence.
- [ ] Open the candidate preview in Safari and inspect Simple, Advanced and Developer modes, Genesis creation/lineage, authority controls, Memory UI, Hive/Genome and responsive layouts.
- [ ] Confirm the proposed source PR merge order; resolve any desired order changes before merging.
- [ ] Approve any later merge/deployment explicitly. This candidate itself makes no mainline or production change.
