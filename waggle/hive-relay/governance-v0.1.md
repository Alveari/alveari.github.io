# Hive Relay governance and coordination v0.1

Hive Relay is a Waggle-facing coordination module and local design prototype. It places human constitutional decisions and policy evidence beside native Legatus coordination while preserving the seven native move identifiers: `delegate`, `handoff`, `approve`, `fail`, `retry`, `cancel`, and `resume`.

## Contract layers

1. A versioned charter selects founder-led, corporate, cooperative, DAO, public institution or custom defaults. Governance modifiers compose restrictively: quorum and thresholds take the stricter maximum, separation roles are unioned, and escalation/recovery paths are retained. Charter composition does not rewrite a Legatus event.
2. Governance vote evaluation checks eligible members, quorum, unique votes, approval threshold and separation of duties. It returns a governance result with `nativeTransitionPerformed: false`.
3. Policy-pack evaluation checks applicability, effective dates, review dates, source/version references, mandatory conflicts and required evidence references. It makes no legal compliance finding. A mandatory conflict, absent required pack, overdue mandatory review or missing evidence fails closed.
4. A separate boundary may accept a native move name only after injected verifiers accept policy and governance evidence. The move string is preserved. It still performs no native transition or action.
5. Pinned Legatus adapter calls continue to use upstream envelope, signer and verifier callbacks. Genesis portal P-256 signatures are not Legatus/PCP Ed25519 proofs.

Policy packs declare applicability for jurisdiction, industry and organisation type. A `sourceReferences` entry is provenance, not proof that the text is current or legally applicable. Dates and required evidence remain review inputs. Nothing here is legal advice, regulatory certification or a compliance determination.

## Journal and recovery

The local Node CLI uses an explicit JSON file, exclusive writer lock, compare-and-swap revision, writer epoch fencing, append-only sequence, idempotency key and SHA-256 predecessor commitment. Replay checks sequence, uniqueness and the hash chain. A new writer epoch makes an older token unusable. If the caller loses the response after a commit, retry with the same idempotency key returns the committed event when the new writer fence is still current; after another writer acquires a fence, reacquire and retry to discover the event.

`checkpoint --to` and `restore --from --to` require a new destination and verify the journal after copy. Files are mode 0600 where supported. The caller must choose a protected local directory. A process crash may leave a `.lock` file; the tool does not remove it automatically. Confirm no writer process remains, then inspect the journal and remove only that journal's stale lock file before retry.

The journal stores move names, synthetic payloads, evidence references, a structured handover and optional Chronosphere event references. It does not store or mint native Legatus signatures. Evidence references are opaque unless an adapter-specific verifier is supplied. The browser page is a synthetic evaluator; the durable file journal and CLI are separate local tools.

## Verification

Run `node --test tests/hive-relay.test.mjs` and the full existing JavaScript suite with `node --test tests/*.test.mjs`. Memory Commons remains synthetic-test-only and can be run with `python3 -m unittest discover -s tests -p 'test_memory_commons.py' -v`. Browser scenarios run in the isolated Chromium workflow. The Legatus upstream workflow runs its pinned upstream suite and validates adapter outputs against its native schema; these are separately reported checks, not blanket end-to-end conformance claims.

For a local static preview from the repository root, use `python3 -m http.server 8766 --bind 127.0.0.1` and open `http://127.0.0.1:8766/waggle/hive-relay/`. Stop it with Ctrl-C.
