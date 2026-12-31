# ALV-RELEASE-003 — Final acceptance handoff

## Exact local Safari preview

From Mac Terminal, paste this block. It binds an ephemeral available port to localhost only, opens the complete Workshop and TestLab results page in Safari, and keeps the server running until `Control-C`.

```sh
cd /Users/derek/Developer/alvearium/alv-testlab-001
python3 - <<'PY'
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import subprocess

root = Path.cwd()
handler = partial(SimpleHTTPRequestHandler, directory=str(root))
server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
port = server.server_address[1]
base = f"http://127.0.0.1:{port}"
print(f"Workshop: {base}/genesis/", flush=True)
print(f"TestLab:  {base}/testlab/", flush=True)
subprocess.Popen(["open", "-a", "Safari", f"{base}/genesis/"])
subprocess.Popen(["open", "-a", "Safari", f"{base}/testlab/"])
server.serve_forever()
PY
```

Both pages use this temporary random localhost port, so their browser storage is isolated from the published origin. Stop the preview with `Control-C` in the same Terminal window.

## Founder acceptance

- Check the Genesis create/select, lineage, manifest signature verification, permission and erasure flows.
- Check Simple, Advanced and Developer modes, presets, Advanced Settings, Queen Bee bounded family preview, Genome inheritance and local authority scope.
- Check Memory Commons remains synthetic and separate from the local SQLite CLI store; an approval record is not executable authority.
- Follow the Genesis footer link to the TestLab page. Confirm all nine experiment entries and saved synthetic receipts appear with SHA-256 verification labels; narrow viewport layout has passed hosted Chromium.
- Check the TestLab operational/contribution links and confirm the docs distinguish synthetic behavior, schema/upstream checks and full native interoperability.
- Stop the local server with `Control-C`.

## Current evidence and preserved compatibility

PR #13 remains open/draft and PR #14 remains open/draft, stacked on #13; inspect their live PR pages for current heads. Local Node: 91/91; Memory Commons Python: 17/17. Hosted PR #14: 6/6 workflows and 19/19 Chromium browser scenarios passed at the reviewed code checkpoint.

The existing Genesis manifest schema is unchanged from main. Changes in `profile.mjs` add domain-separated signing helpers and do not replace existing manifest/lineage signature paths. TestLab re-exports current Genesis SDK bindings. The PR #13 capability matrix and regression suites cover the remaining browser, identity, authority and Workshop surface.

## Publication consequence and merge order

The ALV-SITE-004 setup previously selected GitHub Pages from `main` and `/(root)`. Under that configuration, merging a content change into `main` automatically makes the website public at `https://alveari.github.io/` and exposes the Workshop/TestLab paths. The repository has no separate Pages deployment workflow; this is the expected built-in branch-source behavior.

I could not re-read the active Pages settings in this environment: the GitHub connector does not expose the Pages settings endpoint, and sandbox DNS prevents direct API/site checks. Before merge approval, confirm in **Repository Settings → Pages** that the source still reads **Deploy from a branch → main → /(root)**. If it does, approve with the understanding that the merge itself publishes. Do not use a Pages deployment workflow or attach another domain as part of this release.

After founder acceptance and explicit approval: merge PR #13; retarget PR #14 to `main`; verify the new base SHA and rerun all six workflows, including Chromium; then review PR #14 separately. This handoff authorizes no merge or publication by itself.
