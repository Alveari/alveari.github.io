const target = document.querySelector("#experiments");
const canonical = value => Array.isArray(value) ? `[${value.map(canonical).join(",")}]`
    : value && typeof value === "object" ? `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonical(value[key])}`).join(",")}}` : JSON.stringify(value);
async function integrity(record) {
    const { evidenceCommitment, ...body } = record;
    const bytes = new TextEncoder().encode(canonical(body));
    const digest = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map(value => value.toString(16).padStart(2, "0")).join("");
    return evidenceCommitment === `urn:sha256:${digest}`;
}
try {
    const response = await fetch("./registry-v1.json", { cache: "no-store" });
    if (!response.ok) throw new Error(`Registry request returned ${response.status}`);
    const registry = await response.json();
    target.replaceChildren();
    for (const experiment of registry.experiments) {
        const article = document.createElement("article"); article.className = "lab-card";
        const title = document.createElement("h2"); title.textContent = experiment.id;
        const hypothesis = document.createElement("p"); hypothesis.textContent = experiment.hypothesis;
        const expected = document.createElement("p"); expected.innerHTML = "<span class=\"tag\">Expected:</span> ";
        const items = document.createElement("span"); items.textContent = experiment.expected.join(" · "); expected.append(items);
        const variables = document.createElement("p"); variables.textContent = `Variables: ${experiment.variables.join(", ")}`;
        const limits = document.createElement("p"); limits.textContent = `Limits: ${experiment.limits.join("; ")}`;
        article.append(title, hypothesis, expected, variables, limits); target.append(article);
    }
    const indexResponse = await fetch("../research/experiments/testlab/records/index.json", { cache: "no-store" });
    if (!indexResponse.ok) throw new Error("Sanitized record index unavailable");
    const index = await indexResponse.json();
    const heading = document.createElement("h2"); heading.textContent = "Sanitized research records"; target.append(heading);
    if (!Array.isArray(index.records) || index.profile !== "alv-testlab-record-index-v1") throw new Error("Unsupported record index");
    if (index.records.length === 0) {
        const empty = document.createElement("p"); empty.textContent = "No retained run records are indexed yet. Run a scenario with --save NAME.json after reviewing its output."; target.append(empty);
    }
    for (const item of index.records) {
        if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}\.json$/u.test(item.file)) continue;
        const response = await fetch(`../research/experiments/testlab/records/${encodeURIComponent(item.file)}`, { cache: "no-store" });
        if (!response.ok) continue;
        const record = await response.json(), card = document.createElement("article"); card.className = "lab-card";
        const title = document.createElement("h3"); title.textContent = `${record.experimentId}: ${record.outcome}`;
        const details = document.createElement("p"); details.textContent = `Hypothesis: ${record.hypothesis}`;
        const evidence = document.createElement("p"); evidence.textContent = `SHA-256 evidence ${await integrity(record) ? "verified" : "FAILED"}: ${record.evidenceCommitment}`;
        const limits = document.createElement("p"); limits.textContent = `Verification limits: ${(record.verificationLimitations ?? []).join("; ")}`;
        card.append(title, details, evidence, limits); target.append(card);
    }
} catch (error) {
    const message = document.createElement("p"); message.textContent = `Experiment registry unavailable: ${error.message}`; target.replaceChildren(message);
}
