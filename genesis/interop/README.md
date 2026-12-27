# ALV-INTEROP-001 scaffold

This folder records the offline discovery, authority and coordination boundary for the Genesis Workshop. It is an experimental browser profile, not a new canonical Genesis manifest version. The authority envelope is separate from gateway lineage and signatures.

Canonical attribution and exact pins are now maintained in [`../../protocols/registry-v1.json`](../../protocols/registry-v1.json). The table below preserves the original audit narrative; reconcile changes in the canonical registry. `upstream-attribution-v0.1.json` is generated from that registry and must not be hand-edited.

## Upstream audit and pins

Reviewed on 2026-12-26. The commit pins below identify the exact public source inspected. The pinned AAA validator/schema subset is copied unchanged under `upstream/aaa/` with its MIT license and scope notice so the browser descriptors can be tested offline. PCP, Context Layer and Legatus source are not vendored into the browser payload.

| Source pin | Reusable interface and conformance material | License boundary and use here |
| --- | --- | --- |
| [agent-aware-starter `79dc09a`](https://github.com/sierracatalina/agent-aware-starter/tree/79dc09a76ba5f2f934e0a3df174cfccf1fbc56ed) | `schemas/agents.schema.json`, `schemas/ai-instructions.schema.json`, `reference/validate-pair.mjs`, `reference/validate.mjs`, and `examples/well-known/*.json`; `action_root` accepts literal `none`. | `LICENSING.md` makes schemas and `reference/validate.mjs` MIT-only because provenance is isolated; listed pair-validator files and examples are MIT OR Apache-2.0. The included copy preserves `LICENSE` and `LICENSING.md` unchanged. |
| [PCP `cc84982`](https://github.com/sierracatalina/PCP/tree/cc84982fb57c9a8f4d3a90a023fde10747a2662b) | `schemas/pcp.schema.json`, `pcp-aaa-action-binding.schema.json`, `pcp-context-authorization.schema.json`; `pcp_reference/validation.py`, `proof.py`, `receipt.py`, `ledger.py`; `conformance/manifest.json` and test vectors. | Repository MIT. Its reference profile is draft and has no production issuer or service. The adapter now maps explicit claims into PCP grant shape and delegates signing and verification to injected PCP-native callbacks. Local callback tests and a pinned-schema CI fixture do not establish full PCP conformance or include a production issuer. |
| [Context Layer `fdb3745`](https://github.com/sierracatalina/context-layer/tree/fdb374535bfeb44d8bb610a3dfea71cd00b27f9c) | `conformance/v0.2.0-draft.1/schemas/{context-request,policy-decision,scoped-context-bundle,receipt}.schema.json`, `adapter-contract.md`, `run.mjs`, fixtures and canonicalization/isolation/policy vectors. | `LICENSING.md`: executable schemas, conformance vectors and implementation are Apache-2.0; prose is CC-BY-4.0. The 0.2.0-draft.1 kit labels itself proposed and unreleased. We reference its separation and adapter-test pattern only. |
| [Legatus `5991f15`](https://github.com/sierracatalina/legatus/tree/5991f154e9ef7dc44e33e76df51094e4aee908a8) | `schemas/envelope.schema.json`, ack/error/journal/PCP schemas, `conformance/legatus.py`, `pcp_verifier.py`, trace scripts and signature fixtures. | Repository MIT. The pinned source explicitly verifies Ed25519 PCP proofs. The Genesis Workshop P-256 portal signature is a different format and trust profile. No Legatus messages are issued here. |

Attribution: “Sierra Catalina, agent-aware-starter, PCP, Context Layer and Legatus,” with links to the pinned source repositories. This review is not a grant of rights beyond each repository's listed license.

## Model mapping

| Alvearium surface | Narrow mapping | Current maturity |
| --- | --- | --- |
| Genesis | Keep the Gateway Manifest, package chain, P-256 public identity and parent-lineage signature unchanged. Carry authority as a separate signed workshop envelope bound to Genesis gateway IDs. | Browser-local create, restore, lineage and package verification work. Authority envelopes in this PR are a local experimental modifier. |
| Kernel69 | Treat origin, guard and identity principles as architecture inputs to future policy profiles. Do not infer trust score, root consensus, post-quantum security or permission from lineage. | Architectural material; this scaffold does not implement Kernel69 mechanisms. |
| Waggle | Discovery metadata and human-facing purpose/approval descriptions can be presented at the interaction boundary. AAA advertises no action root. | Static discovery only; no active agent, handshake transport or callable endpoint. |
| Chronosphere | Expiry and reproducibility timestamps are explicit fields; a receipt can later be adapted to a causal evidence record. | Local wall-clock checks and deterministic fixtures only; no distributed clock, memory network or temporal consensus. |
| Nectar | Future economic/resource policy could be represented as an optional adapter over scoped capabilities. No economic action or chain is required by this profile. | No Nectar adapter, payment, token or chain behavior is implemented. |
| Alvearium Commons | Reuse the existing `ContextProvider`/receipt boundary and keep the browser disclosure shell digest-only. Commons can own a later context adapter without entering Genesis identity. | Existing local/provider and receipt components exist in Commons; this PR adds no Commons runtime or remote retrieval. |
| REA | Store later verification observations in existing REA Core investigation records and retain Commons receipts as evidence. Do not add a competing investigation model. | Mapping only; this PR's test receipt is not a REA record and asserts no external truth. |

The local Authority profile's `signature.method` names the existing Genesis browser P-256 profile; `format` states the raw ECDSA signature representation and the module uses the dedicated `authority-envelope-v1` signing context. It is therefore domain-separated from Genesis manifest and lineage signatures even though it uses the same key type. It is not compatible with PCP Ed25519 identity/proof objects or Legatus detached proofs, and it does not inherit either trust model.

The issuer must be a locally unlocked Hive. A commitment detects changes to the canonical claims. The revocation set is local memory only. A detached delegated envelope records its parent commitment; independent chain verification still needs the parent envelope and its issuer chain. Advanced Settings add a human-selected local trust anchor and attenuate scope, budget, context ceiling, delegation depth, expiry and approval requirements across generations. The deterministic Queen Bee preview creates at most three independent children per request. It does not use a model. These demonstrations do not create network authority, ownership, autonomous execution or secure memory deletion.

## Contract shells

- `../authority.schema.json` is the single local authority-envelope schema. It is not a modification of the Genesis Gateway Manifest schema.
- `../context-disclosure.schema.json` stores digests and disclosure flags, not the context text.
- `../approval-gate.schema.json` requires a human-review class and uses explicit simulated states only.
- `../reproducibility-receipt.schema.json` identifies the contract, fixture set, input commitment, result and adapter version; it is not proof that an external action happened.
- `conformance.json` lists the six deterministic offline cases and explicitly marks network and production actions absent.
- `adapters.mjs` provides a portable opaque JSON record bridge. Import/export preserves upstream payload and signature bytes with a SHA-256 commitment. It does not convert signature algorithms or claim foreign verification. Its PCP projection is an unsigned field mapping, not a PCP grant. A named local verifier callback is required before an imported record can be marked verified.
- `/.well-known/agents.json` and `/.well-known/ai-instructions.json` follow the AAA 0.2 discovery shape. `action_root` is `none`, endpoint list is empty, and autonomous execution is false.

The pinned AAA validator, pair validator, two schemas, pair test and its example pairs are included unchanged under `upstream/aaa/`, with the upstream MIT `LICENSE` and `LICENSING.md`. PCP, Context Layer and Legatus now have separate callback-driven adapters. The `Pinned upstream conformance` workflow checks out exact audited commits in separate read-only jobs, runs the original upstream suites and validates one synthetic adapter output against each pinned native schema. Python direct verifier dependencies are version-pinned; Context Layer uses its upstream npm lockfile with `npm ci`. These checks do not certify native signer callbacks or end-to-end adapter conformance. The packages are absent locally and network access is restricted. Safari preview still requires a founder-run local command because this managed sandbox rejects loopback listeners with `EPERM`.

## Progressive roadmap

1. **Discovery and identity** — establish stable, versioned descriptors, Genesis package identity verification and offline conformance vectors. Current work is limited to the public discovery and browser package boundary.
2. **Authority and capability delegation** — independently review purpose/audience binding, expiry, parent-chain verification, constrained attenuation and revocation semantics; then define transport-specific signed adapters. The current Settings and authority UI is local simulation, not an authority service.
3. **Scoped context** — map Commons ContextProvider requests and receipts to a disclosure contract with explicit data minimization and human approval. No context is currently fetched or shared by the shell.
4. **Coordination and evidence** — adapt envelopes and state transitions to a Waggle/Chronosphere coordination boundary, while recording reproducible observations through Commons and REA. No coordination runtime is implemented here.
5. **Future guarded execution** — only after independent review, explicit opt-in, authority verification and a separate execution adapter. It is outside this change; no production actions are declared.

## ALV-INTEROP-003 offline engine and adapters

- `../authority-engine.mjs` evaluates a data-only proposal against a verified Genesis identity, the local trust anchor, a complete Advanced Settings chain, scope, digest-verified context, cumulative local budgets, approval callback and revocation set. `AuthorityEvaluationEngine` retains budget counters and simulated revocations for its lifetime. It never invokes the proposed action.
- Each allow or deny result carries a SHA-256 committed receipt signed by the accepted Genesis root using a distinct `authority-decision-receipt-v1` signature context. The receipt names evaluated action/resource/purpose/audience, budget use, approval state and context commitments, not context payload. `verifyDecisionReceipt` and `bin/alv-authority.mjs verify-receipt ...` verify a public receipt without a private key.
- `sdk.mjs` and `sdk.d.ts` publish versioned TypeScript interfaces and adapter functions. The engine has no browser UI, model, tool harness, transport or remote service dependency.
- `interop/pcp-adapter.mjs` exports a PCP-shaped native grant only through explicit identity, purpose, budget, parent-map, PCP signer and verifier callbacks. Import verifies the native record and returns a proposal that still needs human review and a separate Genesis-root countersignature. P-256 signatures are never relabeled as Ed25519.
- `interop/context-layer-adapter.mjs` makes a Context Layer request with no context payload, and reduces an imported verified bundle to digest-only local disclosure metadata. Context Layer v0.2-draft.1 uses SHA-256 record integrity, not a Genesis identity signature.
- `interop/legatus-adapter.mjs` builds envelopes only through a native Legatus/PCP signer callback. Imported verified envelopes are coordination observations with `authorityGranted: false`; the PCP grant must be verified separately.
- Callback-backed unit tests demonstrate mapping and fail-closed boundaries, not full protocol conformance. The isolated upstream workflow validates synthetic outbound adapter records against each pinned native schema and separately runs the pinned upstream suites. It does not validate native cryptographic callback implementations or establish end-to-end adapter conformance.
- Recursive Queen Bee planning caps at three descendant generations, three children per Hive and 39 Hives total. Cooperation may be reciprocal. Descriptive execution dependencies are a distinct acyclic graph. Generated identities use the existing Genesis package format and remain independently keyed.

The comprehensive test inventory and fixed-clock synthetic scenarios are listed in [`../../tests/interop-003-matrix.json`](../../tests/interop-003-matrix.json). Browser acceptance uses an isolated Chromium workflow; it does not execute proposed actions or call a model.

## Offline conformance

Run the complete deterministic Node suite listed in the test matrix:

```sh
node --test tests/genesis.test.mjs tests/interop.test.mjs tests/settings-queen.test.mjs tests/upstream-aaa.test.mjs tests/adapters.test.mjs tests/authority-engine.test.mjs tests/protocol-adapters.test.mjs tests/recursive-family.test.mjs genesis/interop/upstream/aaa/reference/validate-pair.test.mjs
```

The suite uses disposable P-256 Hive identities, fixed timestamps, synthetic resource labels and no network. It covers Genesis, Advanced Settings, three-generation authority attenuation, default-deny action evaluation, receipts and CLI verification, PCP/Context Layer/Legatus callback boundaries, recursive Queen Bee lineage, reciprocal cooperation, dependency cycles, discovery and local erasure. It includes six unchanged upstream AAA pair tests. Run Chromium workshop acceptance with `npx playwright test --config tests/browser/playwright.config.mjs`. Pinned PCP, Context Layer and Legatus upstream suites plus the outbound schema fixtures run in isolated GitHub Actions. These suites and schema fixtures do not verify production native signer callbacks or prove end-to-end Alvearium adapter conformance.
