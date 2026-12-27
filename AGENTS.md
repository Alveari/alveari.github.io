# Alvearium repository agent instructions

These rules apply to all work in this repository and to downstream developers extending its protocols, schemas, reference implementations, adapters and documentation.

## Permanent attribution and provenance

- Preserve original protocol names, creators/authorship, licenses, notices, source links and pinned provenance for every integrated third-party component.
- When an external protocol supplies a complete foundational component, retain its identity. In particular, Legatus, PCP, Context Layer and AAA remain named external protocols; an Alvearium interoperability adapter is not the upstream implementation.
- Distinguish in code and documentation between native Alvearium primitives, external protocols, interoperability adapters and original Alvearium extensions. Never describe imported upstream work as an Alvearium invention.
- Do not imply reuse rights beyond the applicable upstream license and included notices. Record missing, custom or unverified license status explicitly; do not silently relicense imported work.
- Apply the same attribution requirements to downstream forks, implementers, contributors and generated documentation.

## Canonical protocol registry

`protocols/registry-v1.json` is the canonical machine-readable record for protocol provenance. Each record must retain creator, upstream repository, license, exact pinned version, integration method, implementation boundaries, Alvearium-specific extensions, verification status/evidence and known limitations.

Before adding or changing an integration, update the registry first, then run:

```sh
node scripts/generate-protocol-provenance.mjs
node --test tests/protocol-provenance.test.mjs
```

Commit generated protocol references with the source change. Do not hand-edit generated files. Keep the Genesis Workshop attribution view and root/Genesis/agent discovery links in sync with generated registry data.

## Authority, data and execution boundaries

- Preserve Genesis manifest and signature compatibility unless a separately versioned proposal explicitly changes it.
- Keep identity, lineage, governance, memory, cooperation and execution authority distinct. Discovery, affiliation, lineage, a Genome, and an approval record do not independently grant executable authority.
- Keep tests deterministic and synthetic. Do not introduce live agent activation, physical execution, credential activation, production permissions, deployment or spending without explicit authorization.
- Do not commit credentials, private Hive backups, private correspondence, protected session transcripts or secret configuration.
- Retain third-party licenses and notices and state precisely whether testing proves schema validity, adapter mapping, upstream conformance, or full end-to-end interoperability.

## Work-order continuity

`ROADMAP.md` is the versioned queue. Keep current checkpoint, dependencies, verification evidence and unresolved boundaries concise. Maintain corresponding public-safe Memory Commons project records. Read the relevant work order, registry entries and project checkpoint before starting work; do not require full conversation history.
