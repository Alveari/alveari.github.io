import { readFile, writeFile } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const registry = JSON.parse(await readFile(new URL("protocols/registry-v1.json", root), "utf8"));
const names = new Set();
for (const item of registry.protocols) {
    for (const key of ["name", "origin", "creator", "license", "integrationMethod", "verificationStatus"]) {
        if (typeof item[key] !== "string" || !item[key].trim()) throw new Error(`Registry entry ${item.name ?? "unknown"} is missing ${key}.`);
    }
    if (names.has(item.name)) throw new Error(`Duplicate protocol name: ${item.name}`);
    names.add(item.name);
    if (!Array.isArray(item.upstreamRepositories) || item.upstreamRepositories.length === 0
        || item.upstreamRepositories.some(repo => !/^https:\/\//.test(repo.url) || !repo.pinnedVersion || !repo.license)) {
        throw new Error(`${item.name}: repository URL, pinned version and license status are required.`);
    }
    for (const field of ["implementationBoundaries", "alveariumExtensions", "verificationEvidence", "knownLimitations"])
        if (!Array.isArray(item[field])) throw new Error(`${item.name}: ${field} must be an array.`);
}

const esc = value => String(value).replaceAll("|", "\\|").replaceAll("\n", " ");
const repoText = item => item.upstreamRepositories.map(repo => `[${esc(repo.url)}](${repo.url}) @ \`${repo.pinnedVersion}\` — ${esc(repo.license)}`).join("<br>");
const markdown = `# Protocol provenance registry v${registry.version}\n\nGenerated from [the canonical machine registry](../protocols/registry-v1.json). Reviewed ${registry.reviewedAt}.\n\n${registry.policy}\n\n| Protocol | Origin and creator | Upstream repository / pin / license | Integration | Verification |\n|---|---|---|---|---|\n${registry.protocols.map(item => `| **${esc(item.name)}** | ${esc(item.origin)}; ${esc(item.creator)} | ${repoText(item)} | ${esc(item.integrationMethod)} | ${esc(item.verificationStatus)} |`).join("\n")}\n\n## Boundaries and extensions\n\n${registry.protocols.map(item => `### ${item.name}\n\n- Implementation boundaries: ${item.implementationBoundaries.map(esc).join("; ")}\n- Alvearium-specific extensions: ${item.alveariumExtensions.length ? item.alveariumExtensions.map(esc).join("; ") : "None recorded."}\n- Verification evidence: ${item.verificationEvidence.map(url => `[${url}](${url})`).join(", ") || "None recorded."}\n- Known limitations: ${item.knownLimitations.map(esc).join("; ")}\n- License notes: ${esc(item.license)}`).join("\n\n")}\n`;

const sections = [
    ["Native Alvearium protocols and extensions", registry.protocols.filter(item => /Alvearium-native|Native Alvearium/.test(item.origin))],
    ["External and adjacent protocols", registry.protocols.filter(item => !/Alvearium-native|Native Alvearium/.test(item.origin))]
];
const architecture = `# Architecture protocol map v${registry.version}\n\nGenerated from [the canonical protocol provenance registry](../protocols/registry-v1.json). The map distinguishes native primitives and extensions from external protocols and adjacent repositories.\n\n${sections.map(([title, items]) => `## ${title}\n\n${items.map(item => `- **${item.name}** — ${item.integrationMethod} Verification: ${item.verificationStatus}.`).join("\n")}`).join("\n\n")}\n\nNo external protocol is renamed as Alvearium work. See [full provenance, licenses, pins and limitations](../docs/protocol-provenance.generated.md).\n`;

const workshop = JSON.stringify({
    profile: "alv-workshop-protocol-attribution-v1", registryProfile: registry.profile,
    registryVersion: registry.version, protocols: registry.protocols.map(item => ({
        name: item.name, origin: item.origin, creator: item.creator, upstreamRepositories: item.upstreamRepositories,
        license: item.license, pinnedVersion: item.upstreamRepositories.map(repo => repo.pinnedVersion).join(", "),
        integrationMethod: item.integrationMethod, implementationBoundaries: item.implementationBoundaries,
        alveariumExtensions: item.alveariumExtensions, verificationStatus: item.verificationStatus,
        verificationEvidence: item.verificationEvidence, knownLimitations: item.knownLimitations
    }))
}, null, 2) + "\n";

const byName = new Map(registry.protocols.map(item => [item.name, item]));
const externalAttributions = [
    ["Agent Aware Starter / AAA", byName.get("AAA / Agent Aware Starter"), 0],
    ["PCP", byName.get("PCP"), 0],
    ["Context Layer", byName.get("Context Layer"), 0],
    ["Legatus", byName.get("Legatus"), 0],
    ["Hive.bnb", byName.get("Hive"), 1]
].map(([name, item, repositoryIndex]) => {
    const repository = item.upstreamRepositories[repositoryIndex];
    return {
        name, upstream: repository.url, commit: repository.pinnedVersion, license: repository.license,
        alveariumRole: name === "Hive.bnb" ? "Attributed architectural source reference only; independent Hive schema copies no upstream code or prose." : item.integrationMethod,
        maturity: name === "Hive.bnb" ? "Upstream architecture proposal; reuse rights remain subject to custom terms." : item.verificationStatus
    };
});
const upstreamAttribution = JSON.stringify({
    profile: "alv-upstream-interop-attribution-v0.1", version: 1,
    classification: "implementation-and-rights-boundary-record", protocols: externalAttributions,
    signatureBoundary: `The ${byName.get("Genesis").name} browser P-256 profile, ${byName.get("PCP").name} proofs and ${byName.get("Legatus").name} native Ed25519 records remain distinct. No signature is relabelled or converted.`,
    notice: registry.policy
}, null, 2) + "\n";

const outputs = new Map([
    ["docs/protocol-provenance.generated.md", markdown],
    ["architecture/protocol-map.generated.md", architecture],
    ["genesis/protocol-attribution.generated.json", workshop],
    ["genesis/interop/upstream-attribution-v0.1.json", upstreamAttribution]
]);
const checkOnly = process.argv.includes("--check");
for (const [path, content] of outputs) {
    const target = new URL(path, root);
    if (checkOnly) {
        const actual = await readFile(target, "utf8").catch(() => null);
        if (actual !== content) throw new Error(`${path} is stale; run node scripts/generate-protocol-provenance.mjs`);
    } else await writeFile(target, content);
}
console.log(`${checkOnly ? "Verified" : "Generated"} ${outputs.size} provenance artifacts from ${registry.protocols.length} canonical registry entries.`);
