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

## Run and contribute a TestLab experiment

Humans and agents can use the same offline commands from the repository root. Node.js is the only runtime dependency for these commands:

```sh
node bin/alv-testlab.mjs list
node bin/alv-testlab.mjs run authority-delegation --preset research-collective
node bin/alv-testlab.mjs sweep queen-bee-family --preset research-collective --generations 1,2,3 --branching 1,2
node bin/alv-testlab.mjs run-definition testlab/definitions/authority-context-governance.json
```

The CLI emits structured JSON. Harnesses may import `handleTestLabRequest` from `testlab/adapter.mjs`; direct SDK consumers can import the existing Workshop exports through `testlab/sdk.mjs`. Consult `testlab/registry-v1.json` first for hypotheses, bounds, protocol versions, source pins, costs and verification limits. A saved receipt contains only sanitized synthetic observations. Do not pass private packages or private keys as experiment inputs.

To propose an experiment, follow the [TestLab contribution guide](../../testlab/CONTRIBUTING.md): use a stable ID, falsifiable hypothesis, bounded variables, expected positive and negative observations, explicit source pins, cost estimate and verification limitations. Implement it as a reviewed deterministic handler that calls existing canonical modules. Add positive and negative tests, schema/registry entries, a reproducible scenario and sanitized result receipt. Data-only composite definitions may compose registered experiments but cannot contain scripts, URLs or executable paths. A contributor proposal does not get a callable action or authority.

To propose a new module, add a separate catalogue proposal under `research/catalogue.json` with maturity and license status, canonical provenance, scope, test vectors, discovery links and limitations. Do not silently add module code to an experiment PR. Preserve external authorship, licenses, native signature formats and source pins; state the implementation evidence separately from upstream suite or schema results. Keep the module independently reviewable and do not claim full interoperability or legal compliance without evidence.

## Protocol provenance

Before a module adapter or upstream component changes, update `protocols/registry-v1.json` with original name, creator, source repository, exact commit/version, license and notices, integration method, implementation boundary, Alvearium-specific extension, verification evidence and limitations. Run `node scripts/generate-protocol-provenance.mjs` and commit its generated outputs. Downstream extensions must retain the same attributions and must not rename an upstream implementation as Alvearium work. See the root [AGENTS.md](../../AGENTS.md).
