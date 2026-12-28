# ALV-RELEASE-002 — TestLab and release readiness

**Candidate:** separate draft PR #14, stacked on consolidated PR #13.  
**Scope:** finish the offline disposable TestLab harness and verify its interfaces and evidence. Existing Workshop implementations from PR #13 remain the base; no new Alvearium protocol primitive is introduced.

## Interface and capability preservation

- `testlab/sdk.mjs` re-exports every current `genesis/sdk.mjs` binding unchanged and adds experiment listing, bounded runs/sweeps, data-only composites, result retention and disposable-state reset.
- `genesis/sdk.mjs` exposes the original Genesis profile operations unchanged, with matching TypeScript declarations. TestLab does not wrap, replace or silently alter manifest/lineage signing, backup restore or local grant verification.
- `testlab/adapter.mjs` accepts strict versioned JSON operations (`list`, `run`, `sweep`, `run-definition`, `reset`); `bin/alv-testlab.mjs` uses the same adapter and outputs JSON. No HTTP/MCP listener or callable production action exists.
- Experiment handlers call existing Genesis, Advanced Settings, Queen Bee, Genome, modifier, Hive organisation, Memory Workshop, PCP, Context Layer, Legatus and Hive Relay modules. The 81-test PR #13 suite remains intact and the expanded local Node suite passes 91/91.
- Human Workshop controls remain unchanged from PR #13. Human and machine discovery now describe the same synthetic limitations.

## Research infrastructure

`testlab/registry-v1.json` names nine hypotheses, variables, expected observations, protocol versions, exact source pins, cost model and limits. Composite JSON definitions may compose at most eight registered scenarios and cannot supply code, paths or shell commands. Sweeps allow at most twelve runs. Result records distinguish local demonstrated behavior from theoretical implications and carry SHA-256 commitments. The human TestLab view verifies retained record commitments.

## Reset and data boundary

Test keys stay as ephemeral WebCrypto objects in a run. The runner releases references in `finally`; it does not claim secure memory wiping. Reset requires an explicit confirmation and deletes only a marked TestLab directory under OS temp, refusing symlinks, unknown markers and extra files. Saved synthetic receipts remain. No real identity, browser workshop storage, Memory Commons, credential, or private archive path is targeted.

## Verification

Local results: TestLab regression **9/9**, full Node regression **91/91**, Memory Commons Python **17/17**, provenance generator check passed, research verifier passed with 12 catalogue entries / 9 experiments / 9 retained records, JSON parsing and changed JavaScript syntax passed. Hosted PR #14: **6/6 workflows passed**, including Chromium **19/19** browser scenarios (the new research-results and narrow-viewport cases both pass). Pinned upstream suites and adapter-schema checks remain separate from full native interoperability.

## Founder acceptance

- [ ] Review PR #14 diff and retain PR #13 unchanged as its parent checkpoint.
- [ ] Confirm local TestLab commands and synthetic result receipts are understandable.
- [ ] Review the TestLab research page in Safari/mobile; hosted Chromium is automated browser evidence, not founder visual acceptance.
- [ ] Review limits: synthetic callbacks, local revocation, no guaranteed key zeroization, no model/network/paid service.
- [ ] Approve any later merge to `main` explicitly. This PR is not a deployment or merge authorization.
