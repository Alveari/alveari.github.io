# ALV-INTEROP-OURO-001 — Ouroboros and Context Layer interoperability research

**Status:** research and interface proposal only  
**Reviewed:** 2026-12-28  
**Current sprint dependency:** staged after ALV-PROVENANCE-001 PR #11; no implementation or upstream changes  
**Source baseline:** Context Layer commit [fdb374535bfeb44d8bb610a3dfea71cd00b27f9c](https://github.com/sierracatalina/context-layer/tree/fdb374535bfeb44d8bb610a3dfea71cd00b27f9c)

## Findings and provenance

Sierra Catalina's own site describes Ouroboros as a model-agnostic workspace for switching models, organizing work and carrying preferences across projects; it says the product is being built on the Context Layer protocol. The public `ouro.chat` page currently presents an early-access signup and a high-level product statement. The public pages reviewed here do not provide a callable API, SDK, stable wire contract, or integration credentials. This work order therefore targets the published Context Layer contract and records Ouroboros only as a potential consumer; it does not infer private APIs or access.

Sources: [Sierra Catalina's work index](https://sierracatalina.com/), [Ouroboros landing page](https://ouro.chat/).

Sierra's public GitHub profile identifies the repositories for [Context Layer](https://github.com/sierracatalina/context-layer), [PCP](https://github.com/sierracatalina/PCP), [Agent Aware Starter / AAA](https://github.com/sierracatalina/agent-aware-starter), and [Legatus](https://github.com/sierracatalina/legatus). Their identities remain independent:

| Component | Existing role | Boundary relevant to Alvearium |
|---|---|---|
| Context Layer | Purpose-bound context request, policy decision, scoped disclosure bundle, proposed memory update and receipt. Its core keeps raw vault access behind the user-controlled policy boundary. | Context disclosure does not itself authorize an external action. |
| PCP | Purpose-bound authority and action capability protocol. | Keep native PCP grants, signature verification, expiry, revocation and budgets distinct from Genesis P-256 identity and Context Layer disclosure records. |
| AAA | Agent-aware discovery and intent descriptors. | Discovery is not authentication, context access or authority. Preserve `action_root: none` absent a separately approved callable action. |
| Legatus | Coordination rail with its native moves and evidence. | Coordination and handoff references do not grant authority or disclose raw context. |

Current Alvearium adapters are projections with injected validators/verifiers, not full native implementations. Their exact source pins and status remain in [the canonical protocol registry](../../protocols/registry-v1.json).

## Existing encrypted local vault: reuse boundary

At the pinned Context Layer revision, the repository contains an experimental `packages/local-core/vault.mjs` implementation, a `local-core` profile, tests and a synthetic local proof. The vault module writes payload objects with AES-256-GCM and authenticated metadata. It accepts a 32-byte key from an injected `keyProvider`; it does not define a production credential broker or key-derivation/custody system. The broader public documentation explicitly says production key custody and end-to-end vendor interoperability are not established.

Code and executable artifacts are under the repository's Apache-2.0 license. The repository separates prose under CC-BY-4.0 in `LICENSE-DOCS`; retain both notices and attribute copied or adapted work by the applicable file scope. Relevant pinned source: [vault module](https://github.com/sierracatalina/context-layer/blob/fdb374535bfeb44d8bb610a3dfea71cd00b27f9c/packages/local-core/vault.mjs), [local-core exports](https://github.com/sierracatalina/context-layer/blob/fdb374535bfeb44d8bb610a3dfea71cd00b27f9c/packages/local-core/index.mjs), [LICENSE](https://github.com/sierracatalina/context-layer/blob/fdb374535bfeb44d8bb610a3dfea71cd00b27f9c/LICENSE), [LICENSE-DOCS](https://github.com/sierracatalina/context-layer/blob/fdb374535bfeb44d8bb610a3dfea71cd00b27f9c/LICENSE-DOCS).

**Proposal:** evaluate the upstream local-core vault and policy modules as an optional storage/disclosure adapter for ALV-VAULT-001. Prefer a thin Alvearium identity, authority and Memory Commons binding around those modules over a second encrypted payload store. Do not copy or wrap the Context Layer implementation until a code-level compatibility review checks its profile, runtime, key-provider contract, threat model, test vectors and license notices. Do not treat the Context Layer vault as an already-complete portable identity vault: encrypted context payload storage, Genesis signing-key storage, API credential brokering, remote synchronization and organization governance are separate concerns.

The key provider must remain an explicit security boundary. No Genesis private key, PCP secret or raw provider credential should be passed into an untrusted context consumer or copied into a bundle. Cross-device portability requires a separately designed user-controlled key transport/recovery method; the local encrypted-vault proof alone does not establish one.

## Proposed interface seams (names are provisional)

1. **Genesis principal binding.** Resolve a verified Genesis gateway/root identity into a Context Layer principal using an explicit, versioned binding record. Carry the Genesis package commitment and verification evidence as provenance. Do not convert or relabel Genesis P-256 signatures as Context Layer or PCP signatures.
2. **Memory Commons context source.** Expose only a selected collection and bounded records through Context Layer selectors. Apply Memory Commons role/read boundaries before disclosure; produce a Context Layer request, policy decision and minimum scoped bundle. Raw vault objects remain inside the local vault boundary.
3. **Context-to-memory proposal.** Map an accepted Context Layer memory update proposal into a Memory Commons write proposal with source principal, task/purpose, retention, provenance and evidence commitment. Require Memory Commons write authorization and any configured human approval independently; a stored approval is not executable authority.
4. **Authority composition.** Require distinct decisions: Context Layer policy allows a disclosure, Genome/organizational constraints narrow permissible purpose/recipient/scope, and the authority engine validates any PCP action grant. A context bundle is not a PCP grant; a PCP grant does not authorize reading private context.
5. **Legatus evidence reference.** Link native Legatus coordination events to minimized Context Layer receipt identifiers or digests. Do not place raw context payloads in a shared journal. Preserve all native Legatus transition names and signatures.
6. **AAA discovery.** Describe local adapter capabilities and profiles as discovery metadata only. Keep `action_root: none` until separately approved and tested callable actions exist.
7. **Ouroboros consumer boundary.** If Ouroboros later publishes a stable API or integration contract, assess it as a replaceable Context Layer consumer. Until then, no network calls, account flows or inferred endpoints are part of the design.

## Isolated implementation and test roadmap

This is a proposed sequence, not evidence that these adapters exist.

- **A — Source and license lock:** pin Context Layer, PCP, AAA and Legatus revisions; record exact source files, license scope, compatibility matrix and upstream vectors. Confirm whether any proposed Ouroboros interface is public and versioned.
- **B — Vault reuse proof:** run upstream synthetic local-core vault tests; add isolated tests for encrypted-at-rest payloads, tampered authenticated metadata, wrong/missing key provider, close/zeroization behavior and filesystem failure. Verify no raw payload appears in bundles, receipts, logs or repository fixtures. Avoid claiming hardened key custody.
- **C — Pure adapter fixtures:** test explicit Genesis-to-Context principal mapping, provenance retention, selector/purpose mapping and exact round-trip of native signatures. Reject unknown profiles, unverified identities, malformed records and any signature conversion.
- **D — Memory Commons boundary:** test selected collection reads, role denial, bounded context, staleness/retention metadata, evidence commitments, proposal-only writeback and independent approval. Test that restore or replay cannot silently reinstate local permissions.
- **E — Authority/governance composition:** positive and negative fixtures for mismatched recipient/purpose, expired/revoked PCP grants, Genome policy conflict, budget overflow, approval-required context, context allowed but action denied, and action allowed but context denied. Default deny on missing verifier or trust binding.
- **F — Legatus and discovery:** verify receipt references in synthetic coordination sequences, idempotent replay, native move preservation and AAA discovery with no callable action root.
- **G — Browser and cross-device acceptance:** synthetic local profile only; prove no cross-device claim until a documented portable key/recovery design and independent tests exist. Any eventual Ouroboros integration must use a public, versioned contract and separate approval.

## Maturity and open questions

The Context Layer v0.2 material is an experimental draft with a public single-user local proof; it is not an adopted standard or security certification. Its site states that managed key custody and end-to-end vendor interoperability are unproven. Existing Alvearium adapter evidence remains mapping/schema/upstream-suite evidence rather than complete integration.

Open research questions: which Context Layer local-core modules are stable enough for an optional dependency; how to bind Genesis identities without cross-protocol signature confusion; how to represent role and Genome restrictions as reducible Context Layer policy inputs; how Memory Commons receipts and Context Layer receipts reference one another without leaking payload; and what public Ouroboros contract, if any, is available for independent adapter testing.

No formal partnership, private API access, operational Ouroboros integration, key custody, hosted service or production capability is claimed.