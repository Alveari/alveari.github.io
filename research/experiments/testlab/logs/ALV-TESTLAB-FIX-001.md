# ALV-TESTLAB-FIX-001 — Queen Bee key-pair accounting

**Recorded:** 2026-12-28  
**Evidence class:** local synthetic test and instrumentation regression  
**Work order:** [PR #14](https://github.com/Alveari/alveari.github.io/pull/14); this checkpoint remains stacked after PR #13.

## Hypothesis

For a Queen Bee family with `g` generations and branching `b`, the scenario should report one generated root identity plus every independently keyed descendant. The expected offspring count is `b + b² + … + bᵍ`; the reported identity key-pair count is that value plus one.

## Configuration and protocol versions

- Preset: `research-collective`
- Generations: 3
- Branching: 2
- Expected descendants: 2 + 4 + 8 = 14
- Expected generated key pairs: 1 root + 14 descendants = 15
- Registry: `alv-testlab-experiment-registry-v1` version 1
- Protocol versions and source pins: recorded in the [corrected synthetic run receipt](../records/fix-001-queen-bee-g3-b2-20261228.json).
- Network requests, model calls and paid services: zero

## Expected and observed behavior

Before correction, a local reproduction returned 14 descendant identity records but `actual.keyPairs` and `computationalCost.identityKeyPairsGenerated` were both 1. The constructor created descendants independently, but the scenario only retained the root in the counter's key-handle list.

Instrumentation now adds every returned descendant Hive to the same key-handle list used for accounting and finally-block reference release. The corrected run passed its signature checks and reported 14 offspring and 15 generated key pairs. Its sanitized receipt commitment is `urn:sha256:a28f39bce0745f887555e9d32599c626f888ec6585e8365c86e0b37eba1a48fd`.

Regression coverage runs all six combinations of generations `[1,2,3]` and branching `[1,2]`. Each asserts the geometric offspring count, unique descendant identities, and total generated key pairs including the root. The 3 × 2 case explicitly asserts 14 offspring and 15 key pairs.

## Registry count clarification

The pinned registry contains **nine definitions**: eight standalone experiments (`genesis-lineage`, `queen-bee-family`, `authority-delegation`, `cooperation-topology`, `genome-modifiers`, `memory-access`, `protocol-adapters`, `legatus-journal`) and one combined definition (`combined-flow`). The test suite now asserts the total is nine and exercises the machine list result against that count. Hermes' reported eight corresponds to counting standalone scenarios only.

## Historical record and reproducibility

The original baseline Queen Bee receipt remains unchanged and indexed at `../records/baseline-queen-bee-family-20261228.json`. Its evidence commitment is preserved. The receipt correctly records the 14 observed offspring but its key-pair cost of 1 is superseded by the corrected run above. Other fields are not invalidated.

Run the sweep regression with:

```sh
node --test tests/testlab.test.mjs
```

Run a fresh corrected receipt with:

```sh
node bin/alv-testlab.mjs run queen-bee-family --preset research-collective --generations 3 --branching 2 --save fix-001-queen-bee-g3-b2-YYYYMMDD.json
```

Identity IDs and receipt commitments vary because independent keys are generated on each run; the count and scenario configuration are reproducible.

## Verification limits and research implication

This finding demonstrates local instrumentation and count behavior only. It does not establish key-generation performance across runtimes, secure memory destruction, remote identity acceptance, or external protocol conformance. WebCrypto does not guarantee secure zeroization. The result indicates that scenario cost accounting must enumerate every identity produced by recursive constructors; a passing lineage check alone does not validate resource reporting.
