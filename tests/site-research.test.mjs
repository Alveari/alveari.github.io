import test from "node:test";
import assert from "node:assert/strict";
import { readFile, access } from "node:fs/promises";
import { spawnSync } from "node:child_process";

test("research catalogue verifier checks public maturity and synthetic experiment commitment", () => {
    const result = spawnSync(process.execPath, ["research/verify.mjs"], { encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /Verified 12 public research entries/);
});

test("portal preserves old pages and exposes research, machine discovery and founder contact", async () => {
    const [html, archive, image] = await Promise.all([
        readFile(new URL("../index.html", import.meta.url), "utf8"),
        readFile(new URL("../archive/homepage-before-research-portal.html", import.meta.url), "utf8"),
        readFile(new URL("../assets/alvearium-social.png", import.meta.url))
    ]);
    assert.match(html, /rel="canonical" href="https:\/\/alveari\.github\.io\/"/);
    assert.match(html, /twitter:card" content="summary_large_image"/);
    assert.match(html, /href="https:\/\/x\.com\/DerekWiner"/);
    assert.match(html, /href="\/llms\.txt"/);
    assert.match(html, /href="\/genesis\/llms\.txt"/);
    assert.match(html, /href="\/research\/llms\.txt"/);
    assert.match(html, /twitter:image" content="https:\/\/alveari\.github\.io\/assets\/alvearium-social\.png"/);
    assert.deepEqual([...image.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
    assert.match(archive, /Alvearium/);
});

test("homepage local links resolve to static files and do not point at absent routes", async () => {
    const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
    const hrefs = [...html.matchAll(/href="(\/[^"#?]+)"/g)].map(match => match[1]);
    for (const href of new Set(hrefs)) {
        const path = href.endsWith("/") ? href + "index.html" : href;
        await access(new URL(".." + path, import.meta.url));
    }
});

test("research portal routes and catalogue files exist", async () => {
    for (const path of ["research/index.html", "research/catalogue.json", "research/catalogue.schema.json", "research/llms.txt",
        "research/modules/CONTRIBUTING.md", "research/experiments/genome-inheritance.json", "research/experiments/reproducibility.schema.json",
        "testlab/index.html", "testlab/registry-v1.json", "testlab/registry-v1.schema.json", "testlab/README.md", "testlab/llms.txt",
        "testlab/composite-definition-v1.schema.json", "testlab/definitions/authority-context-governance.json", "bin/alv-testlab.mjs"]) {
        await access(new URL("../" + path, import.meta.url));
    }
});

test("site and agent discovery describe the offline TestLab without adding callable AAA actions", async () => {
    const [site, agents, aaa, testlab] = await Promise.all(["../llms.txt", "../agents/llms.txt", "../.well-known/agents.json", "../testlab/llms.txt"].map(path => readFile(new URL(path, import.meta.url), "utf8")));
    assert.match(site, /testlab\//); assert.match(agents, /alv-testlab-request-v1|TestLab JSON request adapter/); assert.match(testlab, /no callable network actions/i);
    assert.equal(JSON.parse(aaa).agent_card.endpoints.action_root, "none");
    assert.equal(JSON.parse(aaa).endpoints.length, 0);
});
