# ALV-INTEROP-AGNTCY-001 — AGNTCY interoperability research

**Status:** queued, research only. This note records a bounded research direction for a later isolated work order. It does not implement AGNTCY components, establish partnership, enable discovery services, or activate agents.

## Upstream identity and audit points

AGNTCY is an external open-source initiative. Its Directory, Identity, SLIM and OASF projects retain their upstream names, authorship, source repositories, licenses and independent release processes.

| Upstream project | Role relevant to research | Audit-point commit | License observed at upstream root |
|---|---|---|---|
| [Directory (`agntcy/dir`)](https://github.com/agntcy/dir) | Distributed agent record discovery and resolution | `0db1b90cbcf14d8a807572ce4edc7583957e5578` | Apache-2.0 (`LICENSE.md`) |
| [Identity (`agntcy/identity`)](https://github.com/agntcy/identity) | Agent/MCP identity onboarding and identity verification services | `8f7c1b52b5c4585cbd6308053ff43e076d96927e` | Apache-2.0 (`LICENSE`) |
| [SLIM (`agntcy/slim`)](https://github.com/agntcy/slim) | Secure low-latency messaging transport | `0fa026627ba11633f1dd06652748214f15ed8209` | Apache-2.0 (`LICENSE.md`) |
| [OASF (`agntcy/oasf`)](https://github.com/agntcy/oasf) | Extensible records and vocabulary for agentic resources | `9e03463d02120a386e9c599caa7b682cb144b095` | Apache-2.0 (`LICENSE.md`) |

These are audit-point commits observed during public source review, not a claim that they are stable release pins or suitable dependency versions. Before any reuse, select exact supported releases/commits and inspect nested notices, transitive dependencies, generated assets and compatibility. Do not vendor or copy source during this research-only work order.

## Architectural overlap and boundaries

| AGNTCY area | Possible Alvearium relationship | Boundary to preserve |
|---|---|---|
| OASF records | Optional projection of a Genesis identity, capability descriptions, Hive affiliation and public protocol endpoints into an external discovery vocabulary | OASF description/discovery does not establish Genesis identity, authority, Genome consent or operational truth. Preserve OASF authorship and schema versions. |
| Directory | Discovery adapter for records and endpoints, with verifiable ownership claims where configured | A directory record or result is an untrusted claim until its native signature and trust chain verify. Discovery never grants action authority. Network/service dependencies remain optional. |
| Identity | Explicit identity-binding adapter may relate a Genesis public identity to an AGNTCY identity or badge | Keep key formats, issuer roots, claims and verification independent. No conversion or relabeling of Genesis P-256 signatures as a foreign proof. Binding requires an explicit signed statement and policy. |
| SLIM | Potential transport adapter for message envelopes or coordination references | Transport security is not Legatus coordination, PCP permission, Genome governance, approval or execution. Keep native SLIM framing and trust model. |

Reciprocal exchange should be limited to explicit projections and references: portable identity claims, public capability/discovery records, user-authorized context references, organisational affiliation, and scoped delegation metadata. Private context should not be embedded in discovery records or messages by default. Memory Commons access remains separately scoped. Genome and organisational policy may restrict whether a record is published or a message recipient is eligible; neither substitutes for PCP authority or a human approval gate.

The current public Directory documentation describes OASF-backed content-addressed records and identity/ownership verification; OASF describes resource records rather than a runtime or communication protocol. These roles are compatible with narrow adapters, not a merged canonical schema. See the [Directory record documentation](https://dir.agntcy.org/latest/dir/dir-component-records-validation/), [OASF overview](https://docs.agntcy.org/oasf/open-agentic-schema-framework/), [AGNTCY project index](https://github.com/agntcy), and each upstream repository linked above.

## Proposed interfaces for a later work order

1. **Discovery projection:** canonical Alvearium public descriptor ↔ OASF record, with loss report, source/version metadata, unsupported-field preservation and deterministic round-trip fixtures. AAA discovery remains `action_root: none` unless an independently authorized future change says otherwise.
2. **Identity binding:** a separately versioned binding envelope referencing, but not replacing, each system's native identifiers, public keys, issuer/trust roots, signatures and verification result.
3. **Messaging bridge:** an explicit SLIM message envelope adapter carrying a typed coordination reference (for example a Legatus move/event ID), correlation and provenance. Transport receipt must not be interpreted as task approval or authority.
4. **Context exchange:** a consented opaque reference or projection between Context Layer and Memory Commons. Payload disclosure is separately authorized and bounded; no vault keys or private content in Directory records.
5. **Governance/delegation:** references to signed Genome version, applicable policy decision, PCP grant and approval evidence. A reference is evidence, not a grant; all native objects are independently verified at the receiver.

## Isolated research and testing roadmap

1. Confirm maintainers, governance, release cadence, supported versions, complete license notices and transitive dependency policies from pinned upstream revisions.
2. Write field-by-field mappings for OASF, Directory, AGNTCY identity, SLIM, Alvearium discovery, Genesis, Memory Commons, Genome, PCP and Legatus; identify lossy and ambiguous mappings before coding.
3. Build synthetic, offline fixtures only: valid/invalid native signatures, mismatched issuer, stale/replayed record, conflicting identity binding, malformed capability, private-context leakage, unauthorized recipient, transport success without authority, revoked delegation, and unknown critical fields.
4. Run upstream-provided validation/conformance tests at pinned versions in isolated CI. Report upstream test results, adapter mapping coverage and full interoperability as separate evidence categories.
5. Prototype each adapter independently behind an interface; add cross-adapter scenarios only after module acceptance. Do not start a Directory, SLIM network, identity service, public registration or live agent as part of research.

## Evidence limits

This is a documentation and architecture research checkpoint based on public project documentation and repository metadata. No AGNTCY software was installed or executed here, no external conformance suite was run, no private API was accessed, and no formal relationship is asserted. Public root license files are preliminary indicators only; they do not replace the required complete license and dependency audit.
