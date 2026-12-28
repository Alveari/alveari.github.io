# Alvearium Organisational Memory Commons prototype

Versioned local memory records for projects and agent handovers. This prototype is harness-agnostic: Hermes, Codex or another agent can use the JSON CLI or Python SDK. It does not read existing agent databases, import session archives, call a model, or change agent configuration.

## Local-first storage

The default store is `~/.alvearium-memory-commons/`. The root and scope directories are created with mode `0700`; record, policy, and SQLite files use mode `0600` where supported. Records are portable JSON with a Markdown companion. SQLite FTS5 is a rebuildable local search index. No records, SQLite files, local policy, snapshots, credentials, correspondence, or session transcripts belong in this repository.

The prototype stores only summaries and structured decisions/checkpoints. Keep raw sessions and private correspondence in their existing protected archives. A visibility label is an access filter, not encryption; confidentiality at rest still depends on the host account and disk protections. Local role checks assume a trusted local OS user. They are not an isolation boundary against that user or a malicious process running as that user.

## Start and use the CLI

Python 3.9+ and SQLite with FTS5 are required. There are no third-party Python packages.

```sh
python3 bin/alv-memory --store "$HOME/.alvearium-memory-commons" init
python3 bin/alv-memory --store "$HOME/.alvearium-memory-commons" add \
  --principal codex --project alvearium --kind task_checkpoint --visibility internal \
  --title "Local synthetic checkpoint" --body "Schema and tests are ready for review." \
  --data '{"task":"memory prototype","completed":["schema"],"next":["review"],"blockers":[]}'
python3 bin/alv-memory --store "$HOME/.alvearium-memory-commons" context \
  --principal codex --project alvearium --budget 4000
python3 bin/alv-memory --store "$HOME/.alvearium-memory-commons" search \
  --principal codex --project alvearium --query 'schema review'
python3 bin/alv-memory --store "$HOME/.alvearium-memory-commons" verify
```

Every command returns structured JSON on stdout. Errors return JSON on stderr and a nonzero status. Initial context defaults to a 4,000-token estimate and accepts 500–5,000 estimated tokens. The estimate is byte based, not the tokenizer of a particular model; a sparse project returns less. Context selects current project-state, decisions, approvals and checkpoints first, omits stale records, and includes structured payloads. Use selective FTS search for later retrieval.

`init` creates a local `policy.json` for `owner`, `codex`, `hermes`, and `reviewer`. Review and edit it locally under steward control before sharing a store. The example policy is documentation only. Codex and Hermes can read project records and write ordinary internal records and decisions. Approval writes and confidential access require additional roles. Records must name the authenticated CLI principal as author. The CLI principal is a local assertion, not cryptographic authentication; do not expose the store to untrusted local processes.

## Record types and provenance

Record profile `alv-memory-record-v1` includes project, kind, visibility, epistemic status, title, summary/body, structured data, author, creation/update times, review deadline, status, tags and provenance. Kinds are `project_state`, `decision`, `approval`, `task_checkpoint`, `agent_handover`, and `note`. The project-state payload has its own `alv-project-state-v1` schema. Decisions, approvals, checkpoints and handovers have required structured fields enforced by the SDK. Epistemic labels distinguish observations, assertions, interpretations and claims marked as verified facts; the label itself is not proof. The initial context selects only the latest readable project-state record.

Records are append-only through this interface. Store a new project-state manifest for a new checkpoint; initial context selects the newest readable, non-stale state while earlier records remain available for history. This prototype has no delete, rewrite, or merge command.

Provenance can carry a source reference and SHA-256 commitment, Genesis gateway ID, Advanced Settings authority commitment, and Chronosphere event ID. Those values remain opaque references. This prototype does not verify a Genesis package, authority envelope, or Chronosphere event and does not confer permissions from them.

Deduplication hashes semantic record content and provenance before a write; a duplicate returns the existing record ID instead of overwriting it. `review_after` produces a stale flag in search and excludes stale items from initial context. Keep sensitive details out of titles, tags, and provenance too.

## Python SDK

Add `memory-commons/src` to `PYTHONPATH`, then instantiate a local client:

```python
from alv_memory_commons.sdk import MemoryClient

memory = MemoryClient(principal="codex")
results = memory.search("release checkpoint", project="alvearium")
context = memory.context("alvearium", budget=4000)
```

The SDK and CLI call the same role-filtered store. Harness-specific adapters can invoke the CLI with JSON stdin/stdout or use this SDK; this PR does not install Hermes/Codex hooks or change their settings.

The Genesis Workshop also contains a separate synthetic-only browser panel for
demonstrating roles, visibility, record kinds, review dates, selective retrieval,
context budgets and integrity-checked exports. It does not connect to this SQLite
store and it never imports local memory or session archives. Its UI approval
records do not confer authority.

## Checkpoint and recovery

Create a full local snapshot before handover or maintenance:

```sh
python3 bin/alv-memory --store "$HOME/.alvearium-memory-commons" checkpoint \
  --principal owner --label pre-handover
```

The snapshot contains the SQLite index, role policy, and JSON/Markdown records. It includes confidential records and therefore stays in the protected local store. Copy or move it only through an approved encrypted backup channel. Verify the active store with `verify`. Restore to a new, nonexistent location so recovery cannot replace the active store:

```sh
python3 bin/alv-memory --store "$HOME/.alvearium-memory-commons" restore \
  --principal owner --snapshot "$HOME/.alvearium-memory-commons/snapshots/<snapshot>" \
  --to "$HOME/.alvearium-memory-commons-recovered"
```

The restore command verifies the new copy and refuses an existing destination. Compare it with the original before changing any harness path manually. No harness path is changed by this prototype.

## Validation

Run synthetic-only tests without touching the default store:

```sh
python3 -m unittest discover -s tests -p 'test_memory_commons.py' -v
```

The tests cover FTS, portable records, visibility/role enforcement, controlled approvals, deduplication, stale data, context budgets, opaque integration references, snapshots, restore, tamper detection and JSON CLI behavior. Fixtures contain synthetic values only.
