# Waggle Hive Relay prototype

Hive Relay is the human-facing Legatus coordination and governance shell under development. Read [governance-v0.1.md](governance-v0.1.md) for contract boundaries, local recovery and verification.

The browser module is synthetic and does not activate an agent or submit a Legatus move. The Node CLI operates on an explicitly selected local JSON journal. Native Legatus and PCP signatures remain upstream-native and use adapter-provided callbacks.

```sh
node --test tests/hive-relay.test.mjs
node bin/hive-relay.mjs init --file /tmp/hive-relay-synthetic.json
node bin/hive-relay.mjs writer --file /tmp/hive-relay-synthetic.json --writer local-reviewer
node bin/hive-relay.mjs verify --file /tmp/hive-relay-synthetic.json
```

Policy source references are provenance only. The module never makes a legal compliance conclusion.
