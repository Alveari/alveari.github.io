# Contributing a research module

A contribution may be a protocol model, schema, adapter, implementation or reproducible experiment. Keep architecture claims separate from implementation evidence.

## Required module record

Add an entry to `../catalogue.json` with a stable lowercase identifier, human name, maturity, authoritative upstream source, implementation location, license status, demonstrated capabilities and explicit limitations. Pin upstream source to an exact commit in the module documentation. Link the license and notices at the authoritative source. Do not imply a fork or license permission if the source terms do not grant it.

## Required technical materials

1. Versioned canonical schema or a clear explanation of why no schema applies.
2. Human-readable purpose and module boundary description.
3. Source/provenance table, exact versions and attribution.
4. Positive and negative synthetic fixtures with stable expected outcomes.
5. Offline reproduction commands and deterministic environment assumptions.
6. Security/trust model, authority boundary and known limitations.
7. Machine-readable discovery entry in the module's `llms.txt` or catalogue.

Use biological terminology only as approachable interface language; show the canonical technical field name alongside it. Keep identity, governance, memory, cooperation and execution permissions separate. Make custom identifiers extensible without weakening validation of known critical fields.

Never include credentials, private Hive packages, private memory, raw private correspondence or unpublished session transcripts. No test should execute external actions, start services, spend funds or activate agents. Any future integration work requires its own explicit checkpoint and approval boundary.

## Protocol provenance

Before a module adapter or upstream component changes, update `protocols/registry-v1.json` with original name, creator, source repository, exact commit/version, license and notices, integration method, implementation boundary, Alvearium-specific extension, verification evidence and limitations. Run `node scripts/generate-protocol-provenance.mjs` and commit its generated outputs. Downstream extensions must retain the same attributions and must not rename an upstream implementation as Alvearium work. See the root [AGENTS.md](../../AGENTS.md).
