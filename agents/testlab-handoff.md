# Hermes handoff — Disposable Hive TestLab

TestLab is a local Node CLI/SDK over existing Genesis Workshop functions. It does not connect to a model, network, MCP server, external tool, live Hive, or credential. Every run makes fresh P-256 test keys. It prints structured JSON and drops process references when finished.

From the repository root:

```sh
node bin/alv-testlab.mjs list
node bin/alv-testlab.mjs run genesis-lineage --preset personal-companion
node bin/alv-testlab.mjs run authority-delegation --preset research-collective
node bin/alv-testlab.mjs run genome-modifiers --preset research-collective
node bin/alv-testlab.mjs run memory-access --preset personal-companion
node bin/alv-testlab.mjs run protocol-adapters --preset research-collective --save adapter-smoke.json
node bin/alv-testlab.mjs sweep queen-bee-family --generations 1,2,3 --branching 1,2
node bin/alv-testlab.mjs run-definition testlab/definitions/authority-context-governance.json
node bin/alv-testlab.mjs reset --confirm-disposable
```

The same harness request can be made through the SDK without CLI argument parsing:

```sh
node --input-type=module -e 'import { handleTestLabRequest } from "./testlab/adapter.mjs"; const r = await handleTestLabRequest({profile:"alv-testlab-request-v1",version:1,requestId:"hermes-local-001",operation:"run",experimentId:"authority-delegation",options:{preset:"research-collective"}}); console.log(JSON.stringify(r));'
```

Direct SDK consumers may also import the original Genesis functions (`createGateway`, `verifyBundle`, `exportKey`, `restoreKey`, `issueGrant`, `readStatus`, manifest validation and canonical parsing) from `testlab/sdk.mjs`. `genesis/sdk.d.ts` documents the typed package and authority interfaces. The JSON TestLab request contract never accepts or returns private key bytes.

Use the [machine registry](../testlab/registry-v1.json) to select an experiment and inspect its hypothesis, protocol versions, source pins, expected results and limitations. `--save` writes only a sanitized JSON result in `research/experiments/testlab/records/`; it never saves private keys. Reset erases only the marked TestLab temp directory. It preserves the saved research receipts and all other local stores.

For a concise Memory Commons context, if the local store is already configured and the caller has the `hermes` read role:

```sh
python3 bin/alv-memory --store "$HOME/.alvearium-memory-commons" context --principal hermes --project alvearium --budget 2000
python3 bin/alv-memory --store "$HOME/.alvearium-memory-commons" search --principal hermes --project alvearium --query 'TestLab release checkpoint'
```

Do not read raw session archives. TestLab evidence is synthetic and not agent identity, role authority, compliance proof, or real-world evidence. Adapter runs use synthetic callbacks; they do not prove native signatures or remote trust. WebCrypto key references are released, but secure memory zeroization is not guaranteed.
