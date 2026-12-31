# Contributing a TestLab experiment

Experiments are data-only registry entries plus reviewed, deterministic handlers. Keep code in an explicitly imported module; never load a contributor path supplied by a request, use `eval`, execute shell fragments from fixtures, or make network/model calls.

Each definition must include a stable ID, falsifiable hypothesis, bounded input variables, expected observations, protocol/profile versions, computational-cost model, negative cases and verification limitations. The handler accepts validated options and uses synthetic identities only. Every identity key must be newly generated for that run; never import user packages, keys, credentials, memory stores or backups.

Use the shared Genesis, Authority, Genome, Hive, Memory Commons, Hive Relay and protocol adapter implementations when applicable. Do not clone a protocol implementation or rewrite upstream signature logic. Preserve upstream names, licenses, pins and trust boundaries under `AGENTS.md`.

Research records may contain public package IDs, hashes and synthetic outcomes. They must not include private keys, raw user data, secrets, or personal memory. Add positive and negative tests, update `registry-v1.json` and its schema, and explain which checks are local simulation, native schema validation, upstream conformance or full interoperability. A hypothesis or implication must never be presented as observed evidence.

Run `node --test tests/testlab.test.mjs` and `node --test tests/*.test.mjs`. If the change touches an upstream adapter, run the pinned upstream workflow. Contribution code does not gain authority to perform external actions.
