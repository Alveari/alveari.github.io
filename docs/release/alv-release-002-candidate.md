# ALV-RELEASE-002 — TestLab and release readiness

**Candidate:** separate draft PR #14, stacked on consolidated PR #13.  
**Scope:** finish the offline disposable TestLab harness and verify its interfaces and evidence. Existing Workshop implementations from PR #13 remain the base; no new Alvearium protocol primitive is introduced.

## Interface and capability preservation

- `testlab/sdk.mjs` re-exports every current `genesis/sdk.mjs` binding unchanged and adds experiment listing, bounded runs/sweeps, data-only composites, result retention and disposable-state reset.
- `testlab/adapter.mjs` accepts strict versioned JSON operations (`list`, `run`, `sweep`, `run-definition`, `reset`); `bin/alv-testlab.mjs` uses the same adapter and outputs JSON. No HTTP/MCP listener or callable production action exists.
- Experiment handlers call existing Genesis, Advanced Settings, Queen Bee, Genome, modifier, Hive organisation, Memory Workshop, PCP, Context Layer, Legatus and Hive Relay modules. The prior 81-test Workshop/release suite remains intact.
- Human Workshop controls remain unchanged from PR #13. Human and machine discovery now describe the same synthetic limitations.

## Research infrastructure

`testlab/registry-v1.json` names nine hypotheses, variables, expected observations, protocol versions, exact source pins, cost model and limits. Composite JSON definitions may compose at most eight registered scenarios and cannot supply code, paths or shell commands. Sweeps allow at most twelve runs. Result records distinguish local demonstrated behavior from theoretical implications and carry SHA-256 commitments. The human TestLab view verifies retained record commitments.

## Reset and data boundary

Test keys stay as ephemeral WebCrypto objects in a run. The runner releases references in `finally`; it does not claim secure memory wiping. Reset requires an explicit confirmation and deletes only a marked TestLab directory under OS temp, refusing symlinks, unknown markers and extra files. Saved synthetic receipts remain. No real identity, browser workshop storage, Memory Commons, credential, or private archive path is targeted.

## Verification required

Run `node --test tests/testlab.test.mjs`, `node --test tests/*.test.mjs`, `python3 -m unittest discover -s tests -p 'test_memory_commons.py' -v`, provenance generation check and `node research/verify.mjs`. Hosted Chromium, module, upstream and dossier workflows must pass on PR #14. Upstream suite and adapter-schema checks remain separate from full native interoperability.

## Founder acceptance

- [ ] Review PR #14 diff and retain PR #13 unchanged as its parent checkpoint.
- [ ] Confirm local TestLab commands and synthetic result receipts are understandable.
- [ ] Review the TestLab research page and browser/mobile acceptance.
- [ ] Review limits: synthetic callbacks, local revocation, no guaranteed key zeroization, no model/network/paid service.
- [ ] Approve any later merge to `main` explicitly. This PR is not a deployment or merge authorization.
