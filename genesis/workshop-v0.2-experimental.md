# Genesis Workshop v0.2 experimental experience

This is a versioned portal presentation and optional data-profile layer. It does not alter the Genesis 0.1.0 gateway manifest, browser package profile, existing lineage signature, authority v0.1 or Advanced Settings v0.1 signature format.

## Presentation and parity

Simple, Advanced and Developer are views over the same workshop state. Simple introduces local Hive creation and editable personal companion, business department, research collective and federated organisation presets. Fully custom leaves all inputs operator-controlled. Advanced exposes the prior authority, Advanced Settings, protocol bridge, Queen Bee, restore, backup, verification and local erasure controls. Developer adds schema/SDK/CLI links, capability identifiers and declarative blueprint tooling. Hiding a panel in Simple does not remove its underlying package or signature functions.

The [parity matrix](workshop-parity-v0.2.md) maps all pre-existing UI fields, module exports, schemas, CLI and SDK interfaces to retained paths and independent tests.

## Canonical boundaries

- Genesis manifest identity/lineage depth: 32 generations (`profile.mjs::maxDepth`). Package size remains 256 KiB and files retain duplicate-key and nesting checks. Parent lineage carries no permissions.
- Authority delegation depth: separately bounded in its profile. `alv-authority-workshop-v0.1` and `alv-advanced-settings-v0.1` remain byte/signature-compatible with the existing UI. New limits use `alv-authority-limits-v0.2-experimental`.
- Approval threshold, offspring branching and computational resource ceilings are distinct values. Until-revoked lifetime uses explicit `expiresAt: null`; it cannot widen resource/action scope, budget, delegation, approval or context ceilings. Local revocation is simulated, not network-wide.
- The existing Queen Bee create path remains batch-capped for compatibility. The new `alv-lazy-family-plan-v0.1` computes counts and inspects a bounded window (maximum one million proposed nodes) without eagerly building a tree. Inspection is not identity creation.
- Signed `alv-organisational-blueprint-v0.1` is strict declarative data. Root and Queen Bee plans cannot include unknown fields or executable material. Applying a blueprint copies values to editable controls; it does not create a Hive.

## Memory Commons workshop

The portal memory panel uses synthetic records only. It demonstrates role-filtered visibility, record-kind write gates, review dates, stale filtering, an estimated context budget, selective search, portable export and SHA-256 integrity verification. It does not connect the browser to the local Python/SQLite store, create durable workshop records or import Hermes/Codex archives. The existing CLI and SDK remain documented in [Memory Commons](../memory-commons/README.md).

A memory approval is data for review. It is never an authority envelope or executable permission. Public/internal/confidential labels remain separate; they are not encryption. A Genesis gateway ID can be carried as provenance, but process names such as Codex or Hermes are not authenticated by this widget.

## Experimental authority limits profile

The profile requires a valid Genesis package and an explicitly human-confirmed local root. It uses a distinct signature context from Genesis manifests, authority v0.1, Advanced Settings, decision receipts and upstream Ed25519 signatures. It is not a PCP or Legatus proof. Until revoked means only that this local envelope has no expiry timestamp and must be checked against the local revocation set. This browser does not enforce the budget on a real process.

## Verification

Run JavaScript regression and profile tests with `node --test tests/*.test.mjs`, Memory Commons tests with `python3 -m unittest discover -s tests -p 'test_memory_commons.py' -v`, and the independent Chromium suite through GitHub Actions. Browser display mode does not change native cryptographic package behavior.

For a local static preview on a Mac, run from this checkout:

```sh
cd "$HOME/Developer/alvearium/alv-workshop-004-dev"
python3 -m http.server 8765 --bind 127.0.0.1
```

Then open `http://127.0.0.1:8765/genesis/`. Stop the server with Ctrl-C.
