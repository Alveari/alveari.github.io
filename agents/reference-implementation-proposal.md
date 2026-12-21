# Proposal for an Alveari reference implementation

**Status:** Proposal for founder review. The website and browser-local Genesis
workshop are available today. Implementation repositories, an SDK, a
standalone CLI and an MCP server are proposed deliverables.

## Purpose and scope

Alvearium is the open protocol architecture. The upstream repositories
publish the drafts and maintain their own revision history. Alveari is a
prospective independent provider of one reference implementation. Its
deliverables would declare the upstream revisions they support. Other
implementers can choose different runtimes and can verify portable packages
without relying on an Alveari service. The proposed Foundation’s institutional
status is described in its [provisional declaration](../foundation/index.html.md).

Begin with a local verifier for the provisional Genesis v0.1.0 manifest and
the browser’s experimental package profile, following the
[versioned technical reference](../docs/genesis/v0.1.0/). Signing, custody,
gateway hosting, delegated execution and network-wide authority enforcement
sit outside the first release.

## Deliverables and sequencing

| Deliverable | Initial acceptance criteria |
| --- | --- |
| Reference implementation fork | Identify the exact upstream base and record per-file reuse rights. If rights are confirmed, keep the upstream Git history, copyrights and notices, label independent changes and link the upstream conformance plan. If reuse rights remain unclear, propose a separately written implementation based on material that can be used and reviewed. |
| SDK | Offer one local verifier for version selection, manifest validation, signatures and lineage. Return structured results that separate invalid evidence, unsupported profiles and operator trust decisions. Use established cryptographic libraries and disposable fixtures. |
| CLI | Wrap the same verifier for an operator-selected local public package. Output stable JSON, exit nonzero for invalid or unsupported input, enforce input limits and leave the file unchanged. Keep the verification command offline. |
| MCP adapter | Start with a local, read-only adapter that calls the SDK’s verifier on explicitly supplied public package data. Describe its supported profile and limits in the tool schema. Return structured verification results. Keep signing, private backups, network access and side effects outside this adapter. |

All four deliverables should reuse the same applicable fixtures and checks.
Record the licence decision before creating a fork or publishing software.
Then implement the verifier and SDK first. Add the thin CLI next. Add the MCP
adapter only after CLI parity and operator-controlled access have been tested.

## Release evidence and boundaries

- Record the canonical upstream commit, supported schema and profile IDs,
  dependency versions and known deviations in every release. A compatibility
  claim requires the applicable upstream and local regression results.
- Run positive tests with public fixtures and negative tests for malformed,
  oversized, unsupported or tampered packages. Reject requests outside the
  tool’s declared input and capability scope.
- Treat packages, discovery files, descriptions and embedded metadata as
  untrusted input. Use bounded input, no automatic URL resolution or action on
  package contents, and predictable errors. Keep secrets and private backups
  out of logs, tool schemas and model context.
- For MCP, select a protocol version at implementation time and follow the
  [MCP tools specification](https://modelcontextprotocol.io/specification/latest/server/tools).
  Demonstrate an operator can review and deny tool use. A verification
  result conveys evidence, and an independent authorisation decision governs
  any later action.
- The [Genesis repository](https://github.com/DerekWiner/alvearium-genesis) had
  no repository-wide licence in the pinned revision. The registry contract’s
  MIT declaration applies to that file. A GitHub fork option does not settle
  off-platform reuse rights. Keep the existing upstream and site licences
  intact and verify rights for all included material before a fork or release.

Repository creation, software publication and any hosted service remain
separate decisions for founder approval.
