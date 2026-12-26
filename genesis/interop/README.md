# ALV-INTEROP-001 scaffold

This folder records the offline discovery, authority and coordination boundary for the Genesis Workshop. It is an experimental browser profile, not a new canonical Genesis manifest version. The authority envelope is separate from gateway lineage and signatures.

## Upstream audit and pins

Reviewed on 2026-12-26. The commit pins below identify the exact public source inspected. The pinned AAA validator/schema subset is copied unchanged under `upstream/aaa/` with its MIT license and scope notice so the browser descriptors can be tested offline. PCP, Context Layer and Legatus source are not vendored into the browser payload.

| Source pin | Reusable interface and conformance material | License boundary and use here |
| --- | --- | --- |
| [agent-aware-starter `79dc09a`](https://github.com/sierracatalina/agent-aware-starter/tree/79dc09a76ba5f2f934e0a3df174cfccf1fbc56ed) | `schemas/agents.schema.json`, `schemas/ai-instructions.schema.json`, `reference/validate-pair.mjs`, `reference/validate.mjs`, and `examples/well-known/*.json`; `action_root` accepts literal `none`. | `LICENSING.md` makes schemas and `reference/validate.mjs` MIT-only because provenance is isolated; listed pair-validator files and examples are MIT OR Apache-2.0. The included copy preserves `LICENSE` and `LICENSING.md` unchanged. |
| [PCP `cc84982`](https://github.com/sierracatalina/PCP/tree/cc84982fb57c9a8f4d3a90a023fde10747a2662b) | `schemas/pcp.schema.json`, `pcp-aaa-action-binding.schema.json`, `pcp-context-authorization.schema.json`; `pcp_reference/validation.py`, `proof.py`, `receipt.py`, `ledger.py`; `conformance/manifest.json` and test vectors. | Repository MIT. Its reference profile is draft and has no production issuer or service. The Workshop uses purpose, audience, scope, expiry, constrained-delegation and revocation concepts only; it does not implement PCP proofs, budgets or ledgers. |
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

The pinned AAA validator, pair validator, two schemas, pair test and its example pairs are included unchanged under `upstream/aaa/`, with the upstream MIT `LICENSE` and `LICENSING.md`. PCP, Context Layer and Legatus protocol-specific adapters remain outstanding. The `Pinned upstream conformance` workflow checks out their exact audited commits in separate read-only jobs and runs the original upstream suites. Python direct verifier dependencies are version-pinned; Context Layer uses its upstream npm lockfile with `npm ci`. This validates the pinned upstreams independently and does not certify Alvearium adapter conformance. The packages are absent locally and network access is restricted. The broad AAA suite and Safari preview also need loopback listeners, which the managed execution sandbox rejects with `EPERM`. Do not treat the opaque bridges or local tests as conformance to those three protocols.

## Progressive roadmap

1. **Discovery and identity** — establish stable, versioned descriptors, Genesis package identity verification and offline conformance vectors. Current work is limited to the public discovery and browser package boundary.
2. **Authority and capability delegation** — independently review purpose/audience binding, expiry, parent-chain verification, constrained attenuation and revocation semantics; then define transport-specific signed adapters. The current Settings and authority UI is local simulation, not an authority service.
3. **Scoped context** — map Commons ContextProvider requests and receipts to a disclosure contract with explicit data minimization and human approval. No context is currently fetched or shared by the shell.
4. **Coordination and evidence** — adapt envelopes and state transitions to a Waggle/Chronosphere coordination boundary, while recording reproducible observations through Commons and REA. No coordination runtime is implemented here.
5. **Future guarded execution** — only after independent review, explicit opt-in, authority verification and a separate execution adapter. It is outside this change; no production actions are declared.

## Offline conformance

Run the local and pinned AAA pair suites:

```sh
node --test tests/genesis.test.mjs tests/interop.test.mjs tests/settings-queen.test.mjs tests/adapters.test.mjs tests/upstream-aaa.test.mjs genesis/interop/upstream/aaa/reference/validate-pair.test.mjs
```

The suite uses disposable P-256 Hive identities, fixed timestamps, synthetic resource labels and no network. It covers commitment/signature changes, expiry, revocation, scope widening, purpose mismatch, multigeneration attenuation, explicit root trust, budgets, approval, context ceilings, cycles, Queen Bee planning, independent Hive keys, discovery and local erasure dependencies. It includes the six pinned upstream AAA pair tests. It does not validate PCP, Context Layer or Legatus conformance.
