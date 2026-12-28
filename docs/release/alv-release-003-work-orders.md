# ALV-RELEASE-003 — Next isolated work orders

These are prepared development briefs only. Start them after founder acceptance of the Workshop/TestLab release checkpoints. Do not implement them in the release candidate.

## ALV-VAULT-001 — Portable identity and Context Layer reuse

**Question:** Can Alvearium reuse Context Layer's encrypted local vault with appropriate licensing, while connecting portable personal context to Genesis identities, Memory Commons, Genome governance and bounded authority?

- First review Context Layer's exact pinned source, license/notices, vault encryption and key lifecycle, storage format, API boundaries and upstream tests. Keep Context Layer identity and credit visible; do not recreate its vault before this audit.
- Reconcile the separate ALV-INTEROP-OURO-001 research note. Treat Ouroboros as an external consumer/project; do not assume private APIs or a partnership.
- Specify narrow portable import/export and principal-binding adapters. Keep cryptographic lineage, personal context, organisational membership, authority envelopes and execution permissions separate. Preserve provenance and native signatures without conversion.
- Test synthetic fixtures offline: malformed/tampered ciphertext or records, identity substitution, unauthorized disclosure, revoked/expired grants, restore/backup behavior and independent implementations.
- No live credential broker, key migration, remote service or MCP action in the initial work. Any vault/key custody behavior requires its own explicit boundary review.

## ALV-INTEROP-AGNTCY-001 — Research and interoperability

- Pin authoritative AGNTCY repositories and exact candidate versions; record origin, authorship, licenses, notices and maturity in the canonical registry before proposing reuse.
- Map discovery, identity, messaging and trust interfaces to Genesis, AAA, PCP, Waggle and Legatus. Identify incompatible identifiers, signatures, transport assumptions and trust roots.
- Start with a research report and data-only interoperability fixtures. Require upstream suites, adapter-specific positive/negative tests and an explicit evidence label before using the word “conformant.”
- No live agents, service activation, external messages or credential exchange.

## ALV-REALITY-001 — Umwelt

- Define replaceable interfaces for observation, evidence, simulation and feedback, with provenance, timestamp/source, uncertainty and epistemic status.
- Test deterministic synthetic observations and adversarially malformed or conflicting evidence.
- Keep sensors and model-backed observations optional. Physical execution and action dispatch remain out of scope.

## WGL-HIVE-001 — Commercial Hive Builder

- Design a separate product wrapper around the canonical Hive/Workshop modules: free local personal use and separately governed paid hosted organisational services.
- Preserve protocol identity and source licensing. Specify tenant isolation, data export/erasure, retention, service boundaries, costs and failure modes before any hosted implementation.
- Do not create repositories, procure services, set prices, accept payment, connect credentials or deploy until each is separately authorized.

## Checkpoint and review gates

Use independent branches and draft PRs, one work order per checkpoint. Read `AGENTS.md`, relevant Memory Commons state, the protocol registry and upstream licenses first. Keep tests offline and synthetic, reuse existing implementations, and document what is implemented versus proposed. Do not merge or publish these work orders as part of ALV-RELEASE-003.
