# Alvearium Disposable TestLab

TestLab is a local Node.js CLI/SDK adapter over the existing Genesis Workshop modules. It lets Hermes, Codex or another harness request a named experiment using JSON without opening the browser for every step. The same `genesis/sdk.mjs` exports remain available from `testlab/sdk.mjs`.

## Quick commands

```sh
node bin/alv-testlab.mjs list
node bin/alv-testlab.mjs run genesis-lineage --preset personal-companion
node bin/alv-testlab.mjs run authority-delegation --preset research-collective
node bin/alv-testlab.mjs run protocol-adapters --preset federated-organisation --save pcp-context-legatus.json
node bin/alv-testlab.mjs sweep queen-bee-family --preset research-collective --generations 1,2,3 --branching 1,2
node bin/alv-testlab.mjs run-definition testlab/definitions/authority-context-governance.json
node bin/alv-testlab.mjs reset --confirm-disposable
```

`list`, `run`, `sweep`, `run-definition` and `reset` return structured JSON. A sweep is limited to 12 runs. Queen Bee scenarios use the implemented local limits: one to three generations, branching one to three, and at most 39 offspring. Keys are independently generated on each run; scenario logic/configuration is reproducible but identity IDs vary. No seeded or reused identity keys are accepted.

## SDK and request envelope

`genesis/sdk.mjs` and this TestLab SDK expose the core Genesis profile operations (`createGateway`, `verifyBundle`, `exportKey`, `restoreKey`, `issueGrant`, `readStatus`, `validateManifest`, `parseFile`, and `canonical`) alongside the authority, settings, Genome, Queen Bee, Memory and protocol adapter exports. The SDK type declarations are in `genesis/sdk.d.ts`. Private backup export remains an explicit local caller operation; TestLab's JSON adapter never accepts or returns private key bytes.

```js
import { handleTestLabRequest } from "./testlab/adapter.mjs";
const result = await handleTestLabRequest({
  profile: "alv-testlab-request-v1", version: 1, requestId: "hermes-local-001",
  operation: "run", experimentId: "authority-delegation",
  options: { preset: "research-collective" }
});
process.stdout.write(JSON.stringify(result));
```

Operations are `list`, `run`, `sweep`, data-only `run-definition` and explicitly confirmed `reset`. Composite definitions reference at most eight existing registered experiments and contain no code, shell fragments, URLs or arbitrary module paths. The request handler has no external-action or credential fields and rejects unknown fields. It is a local library/CLI boundary, not an HTTP endpoint or agent runtime. The exports from `genesis/sdk.mjs` are re-exported unchanged for direct harness use.

## Scenarios

The registry includes isolated Genesis lineage, Queen Bee families, authority delegation, cooperation topology, Genome/modifier inheritance, Memory Commons access, protocol adapters and Legatus journal experiments, plus one combined synthetic flow. The CLI does not call test files; it calls the same protocol modules that the tests exercise.

Presets are editable configuration inputs for personal companion, business department, research collective, federated organisation and custom studies. `--generations` and `--branching` override family scale within bounds. `sweep` performs small Cartesian parameter sweeps. For Queen Bee, `identityKeyPairsGenerated` counts the independently keyed root and every offspring (for example, three generations with branching two produces 14 offspring and reports 15 key pairs). It also records elapsed local time; no network, model or paid service is used.

The [ALV-TESTLAB-FIX-001 research log](../research/experiments/testlab/logs/ALV-TESTLAB-FIX-001.md) records the original undercount, corrected sweep evidence and the nine-definition registry clarification. The earlier baseline Queen Bee receipt is retained as historical evidence and marked there as superseded for key-pair cost only.

| Existing Workshop capability | Machine path | Experiment coverage |
| --- | --- | --- |
| Genesis identity and lineage | Existing exports from `testlab/sdk.mjs`; `run genesis-lineage` | Independent roots, signed parent chain, package verification |
| Authority issuance and bounded delegation | `run authority-delegation` | Attenuation, widening rejection, expiry and simulated revocation |
| Queen Bee family and scale planning | `run queen-bee-family`; `sweep` | Independent child identities across bounded generations and branching |
| Cooperation and dependencies | `run cooperation-topology` | Reciprocal cooperation accepted; execution dependency cycles denied |
| Genome and modifiers | `run genome-modifiers` | Inherited ceilings and attempted child widening |
| Memory Workshop | `run memory-access` | Role, visibility and bounded retrieval behavior on synthetic fixtures |
| External adapter boundaries | `run protocol-adapters` | Synthetic PCP, Context Layer and Legatus callbacks; native proof not claimed |
| Legatus/Hive Relay journal | `run legatus-journal` | Idempotent replay and stale writer denial |
| Cross-module behavior | `run combined-flow` or data-only definition | Identity, policy, authority, memory and coordination boundaries together |

See `genesis/workshop-parity-v0.2.md` for the full browser, CLI, SDK, schema and adapter surface, including functionality not represented as a TestLab scenario.

## Erasure and retention

Private test keys are memory-only WebCrypto `CryptoKey` references and are never written to a file. Each run drops its test-only key references in a `finally` block. WebCrypto does not promise secure memory zeroization; the tool does not claim it.

The reset command requires `--confirm-disposable` and deletes only the marked `alv-testlab-disposable-<uid>` directory under the operating system temporary directory. It refuses symlinks, unexpected files, an unrecognized marker or any other path. It never targets Genesis workshop storage, Memory Commons, real identities, credentials or research records. Sanitized records saved under `research/experiments/testlab/records/` are intentionally preserved by reset.

## Research evidence

Every run emits hypothesis, configuration, protocol versions and source pins, expected/actual checks, a SHA-256 evidence commitment, observed key-pair/runtime costs and verification limitations. Public records are saved only when `--save NAME.json` is supplied. Review a record before committing it. `testlab/research-record-v1.schema.json` defines the record profile. The human results view verifies indexed record commitments in the browser; the machine registry is `testlab/registry-v1.json`.

An observed local synthetic pass is evidence about the tested module path only. Injected PCP/Context Layer/Legatus callbacks do not prove native signatures or remote trust. The existing hosted upstream tests and schema-fixture jobs remain separate evidence categories. Memory UI fixtures are separate from the SQLite CLI store.

## Verification

```sh
node --test tests/testlab.test.mjs
node --test tests/*.test.mjs
python3 -m unittest discover -s tests -p 'test_memory_commons.py' -v
```

No Hermes/Codex configuration is changed. To use Memory Commons after an experiment, follow its local policy and context budget separately; TestLab records do not grant Memory roles or execution authority.

## Experimental post-quantum module

ALV-PQC-001 is isolated from the existing nine-experiment registry and every Genesis signature path. It has its own machine registry, versioned profile schema, JSON CLI and research note. It requires Node.js v26.15.0 in the tested local environment:

```sh
node bin/alv-pqc-testlab.mjs list
node bin/alv-pqc-testlab.mjs run pqc-signature-integrity
node bin/alv-pqc-testlab.mjs run pqc-kem-agreement
node bin/alv-pqc-testlab.mjs run pqc-recursive-recovery
node --test testlab/pqc/pqc-resilience.test.mjs
```

The six synthetic experiments cover ML-DSA-65, ML-KEM-768, SHA-384/SHA3-512 continuity, downgrade-resistant migration, recursive recovery and resource sizing. Keys and shared secrets remain memory-only. ML-KEM WebCrypto APIs are active development; local SLH-DSA is unavailable. Results do not establish FIPS validation, independent interoperability or production suitability. See [`research/alv-pqc-001.md`](../research/alv-pqc-001.md).
