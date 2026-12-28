# Alvearium Genesis

Intelligence has no single origin. [Spawn your Hive in the workshop](./) or
[read the Genesis protocol draft](https://github.com/DerekWiner/alvearium-genesis/blob/main/docs/GENESIS_PROTOCOL.md).

## What the workshop does

The workshop creates an independent signing identity in the browser and signs
a gateway manifest against the provisional
[Genesis 0.1.0 schema](gateway-manifest.schema.json). A Hive can spawn a child
with a separate key. The child package includes signed ancestry that a second
browser can verify locally. Lineage records origin, while signing control
depends on possession of a Hive's key. Ownership is outside the manifest's
scope. Permission for the demo's status read requires a separate, scoped grant
from the parent and expires after 15 minutes.

1. Create an independent Hive or select a local Hive as the parent.
2. Download the public package and verify it with the workshop's file picker.
3. Export the private backup only if you need to retain signing control.
   The private backup is unencrypted. Keep it private and retain the matching
   public package for restoration.
4. Use **Erase Hive** to remove the selected local record, key references and
   grants. Descendants keep their keys and signed ancestry. Restoring a Hive
   from backup restores signing control. Its erased grants stay removed.

Local erasure applies to the tab. Downloaded backups and previously shared
public packages remain wherever their holders store them. Network-wide
revocation and guaranteed secure destruction of browser memory are outside
the erasure feature's scope.

Autonomous agent activation, gateway hosting, peer discovery and network
enforcement are outside this workshop. The browser proof format is
experimental. The [protocol and conformance plan](https://github.com/DerekWiner/alvearium-genesis/blob/main/docs/GENESIS_CONFORMANCE_PLAN.md)
describe broader interoperability work. Solana, BNB and NFT permission
modules are possible future adapters. The workshop requires no wallet,
account, blockchain or inference service.

## Beyond Genesis

These components are optional and replaceable. Interoperability through
documented interfaces is an architectural goal. The workshop runs on its own.

| Component | Current scope and maturity |
| --- | --- |
| [Genesis](https://github.com/DerekWiner/alvearium-genesis) | The public browser workshop is a local demonstration. The upstream protocol is a draft. The Solidity registry is a separate prototype. |
| [Alvearium](https://github.com/DerekWiner/alvearium/blob/main/docs/spawn.md) | The local Python Spawn prototype records bounded model requests and receipts. The broader coordination architecture is a proposal. |
| [Waggle](https://github.com/DerekWiner/waggle.sol) | Proposed human and agent interaction layer. The repository contains code and tests for specific pieces. |
| [Hive](https://github.com/DerekWiner/hive.bnb) | Proposed governance, roles and coordination. The repository contains example code and design material. A workshop Hive is a gateway identity. |
| [Kernel69](https://github.com/DerekWiner/kernel69) | Experimental validation scripts and proposed system-wide trust boundaries. Enforcement depends on integration. |
| [Nectar](https://github.com/DerekWiner/nectar) | Specification and design archive for contribution, incentives and value accounting. A production ledger or payment rail has not been demonstrated. |
| [Chronosphere](https://github.com/DerekWiner/alvearium/blob/main/pages/Whitepaper_chronosphere.md) | Research into temporal memory, continuity and provenance. The whitepaper describes a proposed architecture. |
| [Alvearium Commons](https://github.com/DerekWiner/alvearium-commons/blob/main/docs/icm-integration.md) | An optional ICM context adapter is implemented. General research adapters and reproducibility receipts remain design work. |
| [REA](https://github.com/DerekWiner/rea) | Evidence-first investigation ecosystem. [REA Core](https://github.com/DerekWiner/rea-core) implements a schema and validator. [REA Orchestrator](https://github.com/DerekWiner/rea-orchestrator) is a runnable local dispatcher prototype. |
| [Alvea.net](https://github.com/DerekWiner/alvea-net) | Proposed geospatial stewardship and community resource workflow. A small geographic pilot is the intended first step. |

## Licensing and contributions

- The [website](https://github.com/DerekWiner/alvearium-site/blob/main/LICENSE)
  carries CC0 1.0. The main [Alvearium repository](https://github.com/DerekWiner/alvearium/blob/main/LICENSE)
  carries Apache 2.0 and lists separate [trademark terms](https://github.com/DerekWiner/alvearium/blob/main/TRADEMARKS.md).
  The Chronosphere whitepaper is hosted in that repository.
- Commons, REA, REA Core, REA Orchestrator and Alvea.net carry MIT licence files
  in their respective repositories.
- Waggle, Hive, Kernel69 and Nectar each carry a repository-specific
  `LICENSE` titled “CC0 + Swarm Clause”. Consult the original terms before reuse.
- No repository-wide licence was found for
  [Alvearium Genesis](https://github.com/DerekWiner/alvearium-genesis).
  The registry contract declares MIT in its SPDX header. Foundry dependencies
  carry their own notices. The upstream manifest
  schema and protocol documentation have no separate licence notice in their
  files. Their reuse terms need clarification from the maintainer.

Report portal issues in the [website repository](https://github.com/DerekWiner/alvearium-site/issues)
and protocol or schema questions in the [Genesis repository](https://github.com/DerekWiner/alvearium-genesis/issues).
Use the [Alvearium contribution guide](https://github.com/DerekWiner/alvearium/blob/main/CONTRIBUTING.md)
for wider architecture contributions. The [Genesis discovery index](llms.txt)
and [site-wide index](../llms.txt) link to the source material and dossier.
The [verification notes](verification.md) describe exactly what each local proof establishes.


## Authority and discovery scaffold

The optional Authority modifier creates a browser-local, P-256 signed envelope with a purpose, audience, subject, resource/action labels, expiry, delegation depth, parent commitment and SHA-256 integrity commitment. Its signature uses a separate domain context from Genesis manifest and lineage signatures. PCP/Legatus Ed25519 proof formats and trust models are not interchangeable. Local revocation is a simulation only.

The AAA 0.2 discovery descriptors at `/.well-known/agents.json` and `/.well-known/ai-instructions.json` advertise `action_root: none`, an empty endpoint list and disabled autonomous execution. The context disclosure, approval gate and reproducibility receipt are data-only contract shells. They do not activate an agent or authorize execution.

See the [source pins, interface map and roadmap](interop/README.md) and [offline conformance manifest](interop/conformance.json).

## Advanced Settings and Queen Bee prototype

Advanced Settings require a person to choose a local Hive as a trusted root in the current tab. They sign explicit purpose, scope, budgets, context ceilings, delegation depth, expiry and approval requirements. Delegated settings must narrow the parent limits. This configuration has no execution consumer.

Queen Bee makes a deterministic synthetic family preview. The operator can edit each offspring name, specialist role, reciprocal cooperation links and descriptive execution prerequisites, then create up to three independently keyed child Hives per preview. Each child retains a Genesis-signed lineage to its selected parent. Cooperation links may be reciprocal; execution prerequisites must be acyclic. The prerequisites are not run by this workshop. This is not model inference or agent activation.

The opaque record bridge can round-trip upstream JSON without changing source signature bytes and marks records unverified until a named upstream verifier is run. Pinned upstream suites run in isolated GitHub Actions because their dependencies are unavailable in the restricted local environment. Those independent upstream runs do not establish Alvearium adapter conformance.

## Workshop views and Memory Commons

The Workshop has Simple, Advanced and Developer presentation levels. Four editable
starting blueprints cover a personal companion, business department, research
collective and federated organisation; Fully custom leaves the fields editable.
Advanced retains every existing field for Genesis identity, authority, settings,
scope, budget, context, approval, delegation, protocol import/export, Queen Bee,
restore, backup, verification and erasure. Developer exposes schemas, adapters,
CLI/SDK links, capability identifiers and the declarative blueprint editor.

The experimental `alv-authority-limits-v0.2-experimental` profile distinguishes
identity lineage depth, delegation depth, approval threshold, family branching
and computational resource ceilings. `until-revoked` has an explicit null expiry
and does not remove any scope, budget, delegation, context or approval ceiling.
The existing Genesis manifest and signed lineage path remain unchanged; their
maximum lineage depth is 32. The new lazy family planner can count and inspect a
bounded window up to one million proposed descendants without constructing the
whole population. Inspection is not creation.

Custom root and Queen Bee blueprints are strict declarative data, signed with a
profile-specific P-256 signature context. Unknown fields, including script or
tool fields, are rejected. Applying a blueprint only fills editable controls.

The Memory Commons panel runs synthetic records in browser memory. It demonstrates
role-scoped read/write checks, knowledge kinds, review dates, stale filtering,
context budgets, selective retrieval, portable export and integrity verification.
It does not open the local SQLite store or import Hermes/Codex archives. The
existing [Python CLI and SDK](../memory-commons/README.md) remain independent.
Approval records stored in memory are documentation, not authority. Visibility
labels are not encryption. No identity binding authenticates a local agent process.

See the [v0.2 experimental profile reference](workshop-v0.2-experimental.md) and
[complete functional parity matrix](workshop-parity-v0.2.md).

## Offline authority SDK prototype

The versioned SDK adds a default-deny authority evaluation engine that checks Genesis identity and lineage, trusted-root settings, scoped action/resource, digest-verified context, cumulative local budget, human approval callback and revocation. It does not execute actions. Allow and deny receipts carry signed, verifiable decision evidence. The CLI verifies public receipts without a private key.

PCP, Context Layer and Legatus adapters call explicit native signers, verifiers and identity maps. They preserve protocol-specific trust boundaries. The upstream CI schema fixtures and independent protocol test suites provide reproducible evidence, but they do not establish complete end-to-end adapter conformance. The recursive Queen Bee simulator is capped at three generations and three children per Hive; reciprocal cooperation is allowed while descriptive execution prerequisites remain acyclic.
