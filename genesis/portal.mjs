Warning: truncated output (original token count: 9948)
Total output lines: 680

import {
    createGateway, verifyBundle, exportKey, restoreKey, parseFile,
    maxFileBytes, maxDepth, issueGrant, readStatus
} from "./profile.mjs";
import { eraseHive, eraseAuthorityForHive } from "./workshop.mjs";
import { issueAuthorityEnvelope, verifyAuthorityChain, simulateRevocation } from "./authority.mjs";
import { trustRootLocally, issueAdvancedSettings, verifyAdvancedSettingsChain, eraseAdvancedSettingsForHive } from "./settings.mjs";
import { proposeQueenBeePlan, validateQueenBeePlan, createQueenBeeFamily, queenRoles } from "./queen-bee.mjs";
import { importProtocolRecord, exportProtocolRecord, advancedSettingsToPcpProposal } from "./interop/adapters.mjs";
import { createOriginStatement, verifyOriginStatement } from "./origin.mjs";
import { createGenome, verifyGenome, proposeGenomeAmendment, signGenomeConsent, applyGenomeAmendment } from "./genome.mjs";

const element = id => document.getElementById(id);
const hives = new Map();
const grants = new Map();
const authorityRecords = new Map();
const authorityRevocations = new Set();
const trustedRoots = new Map();
const settingsRecords = new Map();
const settingsRevocations = new Set();
const queenMetadata = new Map();
const protocolRecords = new Map();
const originRecords = new Map();
const genomeRecords = new Map();
let activeGenome = null;
let genomeAmendment = null;
const genomeConsents = new Map();

async function renderProtocolAttribution() {
    const list = element("protocol-attribution-list");
    if (!list) return;
    try {
        const response = await fetch("./protocol-attribution.generated.json");
        if (!response.ok) throw new Error("Registry file unavailable.");
        const registry = await response.json();
        list.replaceChildren();
        for (const protocol of registry.protocols) {
            const item = document.createElement("li");
            const name = document.createElement("strong");
            name.textContent = protocol.name;
            item.append(name);
            const source = document.createElement("a");
            source.href = protocol.upstreamRepositories[0].url;
            source.target = "_blank";
            source.rel = "noopener noreferrer";
            source.textContent = " · source";
            item.append(source);
            const provenance = document.createElement("p");
            const sources = protocol.upstreamRepositories.map(repository => `${repository.url} @ ${repository.pinnedVersion} (${repository.license})`).join("; ");
            provenance.textContent = `Origin: ${protocol.origin}. Creator: ${protocol.creator}. Source pins and licenses: ${sources}. License notes: ${protocol.license}`;
            item.append(provenance);
            const boundary = document.createElement("p");
            boundary.textContent = `Integration: ${protocol.integrationMethod} Verification: ${protocol.verificationStatus}. Limits: ${protocol.knownLimitations.join("; ")}`;
            item.append(boundary);
            list.append(item);
        }
    } catch {
        list.replaceChildren();
        const unavailable = document.createElement("li");
        unavailable.textContent = "Protocol attribution is unavailable. Consult the linked canonical registry.";
        list.append(unavailable);
    }
}
const chainOf = hive => hive.bundle.chain;
const current = () => hives.get(element("active").value);
const latest = hive => chainOf(hive).at(-1).manifest;
const workshopControls = [
    "create-button", "restore-button", "backup", "grant", "read-status", "erase", "active", "download"
].map(element);
const eraseDialog = element("erase-dialog");
let schema;

function renderLineage(id, chain) {
    const nodes = chain.map(({ manifest }) => {
        const item = document.createElement("li");
        item.textContent = manifest.displayName || manifest.id;
        return item;
    });
    element(id).replaceChildren(...nodes);
}

function renderHive() {
    const hive = current();
    element("results").hidden = !hive;
    element("grant-status").textContent = "";
    element("advanced-settings").hidden = hives.size === 0;
    element("queen-bee").hidden = hives.size === 0;
    if (!hive) {
        element("hive-id").textContent = "";
        element("lineage").replaceChildren();
        element("demo").hidden = true;
        return;
    }
    const manifest = latest(hive);
    element("hive-id").textContent = manifest.id;
    element("hive-role").textContent = queenMetadata.get(manifest.id)?.role ?? "";
    renderLineage("lineage", chainOf(hive));
    const parentId = chainOf(hive).at(-2)?.manifest.id;
    element("demo").hidden = !hives.has(parentId);
}

function saveHive(hive) {
    const manifest = latest(hive);
    if (!hives.has(manifest.id)) {
        const label = (manifest.displayName || "Hive") + " · " + manifest.id.slice(11, 19);
        element("active").add(new Option(label, manifest.id));
        if (chainOf(hive).length < maxDepth) element("parent").add(new Option("Child of " + label, manifest.id));
    }
    hives.set(manifest.id, hive);
    element("active").value = manifest.id;
    renderAuthorityOptions();
    renderHive();
}

function renderAuthorityOptions() {
    for (const id of ["authority-issuer", "authority-subject"]) {
        const select = element(id);
        const previous = select.value;
        select.replaceChildren(...[...hives].map(([gateway, hive]) => {
            const option = new Option((latest(hive).displayName || "Hive") + " · " + gateway.slice(11, 19), gateway);
            return option;
        }));
        if (hives.has(previous)) select.value = previous;
    }
    const parentSelect = element("authority-parent");
    const parentValue = parentSelect.value;
    parentSelect.replaceChildren(new Option("No parent grant (root issuer)", ""), ...[...authorityRecords].map(([id, record]) =>
        new Option(record.label, id)));
    if (authorityRecords.has(parentValue)) parentSelect.value = parentValue;
    const recordSelect = element("authority-record");
    const recordValue = recordSelect.value;
    recordSelect.replaceChildren(...(authorityRecords.size
        ? [...authorityRecords].map(([id, record]) => new Option(record.label, id))
        : [new Option("No authority envelopes", "")]));
    if (authorityRecords.has(recordValue)) recordSelect.value = recordValue;
    for (const id of ["settings-root", "settings-issuer", "settings-subject", "queen-root"]) {
        const select = element(id);
        const previous = select.value;
        select.replaceChildren(...[...hives].map(([gateway, hive]) => new Option(
            (latest(hive).displayName || "Hive") + " · " + gateway.slice(11, 19), gateway)));
        if (hives.has(previous)) select.value = previous;
    }
    const parentSettings = element("settings-parent"), priorParent = parentSettings.value;
    parentSettings.replaceChildren(new Option("Root-issued settings", ""), ...[...settingsRecords].map(([id, record]) => new Option(record.label, id)));
    if (settingsRecords.has(priorParent)) parentSettings.value = priorParent;
    const settingsSelect = element("settings-record"), priorSettings = settingsSelect.value;
    settingsSelect.replaceChildren(...(settingsRecords.size
        ? [...settingsRecords].map(([id, record]) => new Option(record.label, id))
        : [new Option("No settings records", "")]));
    if (settingsRecords.has(priorSettings)) settingsSelect.value = priorSettings;
    const bridgeSelect = element("bridge-record"), priorBridge = bridgeSelect.value;
    bridgeSelect.replaceChildren(...(protocolRecords.size
        ? [...protocolRecords].map(([id, record]) => new Option(record.label, id))
        : [new Option("No imported records", "")]));
    if (protocolRecords.has(priorBridge)) bridgeSelect.value = priorBridge;
    for (const id of ["origin-subject", "origin-adopter", "genome-consenting-hive"]) {
        const select = element(id), previous = select.value;
        select.replaceChildren(...[...hives].map(([gateway, hive]) => new Option(
            (latest(hive).displayName || "Hive") + " · " + gateway.slice(11, 19), gateway)));
        if (hives.has(previous)) select.value = previous;
    }
    for (const id of ["origin-signers", "genome-signers", "genome-eligible"]) {
        const select = element(id), previous = new Set([...select.selectedOptions].map(option => option.value));
        select.replaceChildren(...[...hives].map(([gateway, hive]) => new Option(
            (latest(hive).displayName || "Hive") + " · " + gateway.slice(11, 19), gateway)));
        for (const option of select.options) option.selected = previous.has(option.value);
    }
}

const selectedIds = id => [...element(id).selectedOptions].map(option => option.value);
const hivesFor = ids => ids.map(id => {
    const hive = hives.get(id);
    if (!hive) throw new Error("Select a Hive identity that is available in this browser tab.");
    return hive;
});

element("origin-issue").addEventListener("click", async () => {
    try {
        const gatewayBundle = hives.get(element("origin-subject").value);
        if (!gatewayBundle) throw new Error("Select a local Hive identity.");
        const pathway = element("origin-pathway").value;
        const signers = hivesFor(selectedIds("origin-signers"));
        const organisation = element("origin-affiliation").value.trim();
        const adopter = element("origin-adopter").value;
        const statement = await createOriginStatement({ gatewayBundle: gatewayBundle.bundle, pathway,
            organisationalAffiliations: organisation ? [{ organisation, relationship: element("origin-relationship").value.trim() || "member" }] : [],
            genomeTemplateCommitment: pathway === "genome-template" ? element("origin-genome-template").value.trim() : null,
            adoptionEvidence: pathway === "adopted" ? { adopterGateway: adopter, evidenceCommitment: element("origin-adoption-evidence").value.trim() } : null,
            collectiveFounders: pathway === "collectively-founded" ? signers.map(hive => latest(hive).id) : [],
            consentThreshold: Number(element("origin-consent-threshold").value), provenance: [], signers, schema });
        const attestorBundles = signers.map(bundle => ({ bundle: bundle.bundle }));
        const verification = await verifyOriginStatement(statement.statement, gatewayBundle.bundle, attestorBundles, schema);
        originRecords.set(statement.statement.commitment, statement.statement);
        element("origin-output").textContent = JSON.stringify({ ...statement, verification }, null, 2);
        element("origin-status").textContent = "Origin statement signed and cryptographically checked. Experimental founding semantics do not establish organisational authority.";
    } catch (error) { element("origin-status").textContent = error.message; }
});

element("genome-create").addEventListener("click", async () => {
    try {
        const signers = hivesFor(selectedIds("genome-signers"));
        const eligiblePrincipals = selectedIds("genome-eligible");
        const policy = { id: element("genome-policy-id").value.trim(), scope: element("genome-policy-scope").value,
            constraints: JSON.parse(element("genome-constraints").value),
            consent: { mode: element("genome-consent-mode").value, threshold: Number(element("genome-policy-threshold").value), eligiblePrincipals },
            provenance: { source: element("genome-policy-source").value.trim(), version: element("genome-policy-version").value.trim(), effectiveAt: new Date().toISOString(), evidenceCommitments: [] } };
        activeGenome = await createGenome({ genomeId: element("genome-id").value.trim(), policies: [policy], signers, schema });
        const verification = await verifyGenome(activeGenome, signers.map(bundle => ({ bundle: bundle.bundle })), schema);
        genomeRecords.set(activeGenome.commitment, activeGenome);
        genomeAmendment = null; genomeConsents.clear();
        element("genome-output")…3948 tokens truncated…tIssuer: parentRecord?.issuerHive ?? null, schema, now: now.getTime(), revoked: settingsRevocations
        });
        if (hives.get(latest(issuer).id) !== issuer || hives.get(latest(subject).id) !== subject) {
            throw new Error("A participating Hive was erased during signing; no settings record was retained.");
        }
        const commitment = settings.commitment;
        settingsRecords.set(commitment, {
            settings, issuerHive: issuer, subjectHive: subject, issuerId: latest(issuer).id,
            subjectId: latest(subject).id, rootId: anchor.gateway,
            parentCommitment: settings.claims.parentCommitment,
            label: (latest(issuer).displayName || "Hive") + " → " + (latest(subject).displayName || "Hive") + " · " + commitment.slice(-8)
        });
        renderAuthorityOptions();
        element("settings-record").value = commitment;
        status.textContent = "Settings signed and attenuated. Budgets and approvals are configuration only; no action was executed.";
    } catch (error) { status.textContent = error.message; }
    finally { button.disabled = false; }
});

element("settings-verify").addEventListener("click", async () => {
    const record = settingsRecords.get(element("settings-record").value), status = element("settings-status");
    if (!record) { status.textContent = "Select local settings to verify."; return; }
    try {
        const result = await verifyAdvancedSettingsChain(record.settings, record.issuerHive, {
            schema, trustedRoot: trustedRoots.get(record.rootId), subjectHive: record.subjectHive, revoked: settingsRevocations,
            resolveParent: commitment => {
                const parent = settingsRecords.get(commitment);
                return parent ? { settings: parent.settings, issuer: parent.issuerHive, subjectHive: parent.subjectHive } : null;
            }
        });
        status.textContent = "Settings chain verified from the explicitly trusted root. Purpose: " + result.claims.purpose + ". No execution authority was exercised.";
    } catch (error) { status.textContent = error.message; }
});

element("settings-revoke").addEventListener("click", () => {
    const record = settingsRecords.get(element("settings-record").value), status = element("settings-status");
    if (!record) { status.textContent = "Select local settings to revoke."; return; }
    settingsRevocations.add(record.settings.commitment);
    status.textContent = "Local revocation simulated. Descendant settings that depend on this record fail verification.";
});

element("settings-pcp-projection").addEventListener("click", () => {
    const record = settingsRecords.get(element("settings-record").value), status = element("settings-status");
    if (!record) { status.textContent = "Select Advanced Settings first."; return; }
    download(advancedSettingsToPcpProposal(record.settings), "pcp-grant-projection-UNSIGNED.json");
    status.textContent = "Downloaded a non-authoritative PCP field projection. PCP identifiers, verifier and Ed25519 signer remain required.";
});

element("bridge-protocol").addEventListener("change", () => {
    const versions = { aaa: "AAA/0.2", pcp: "pcp/0.1", "context-layer": "context-layer/0.2-draft", legatus: "legatus/0.1" };
    element("bridge-version").value = versions[element("bridge-protocol").value];
});
element("protocol-bridge-form").addEventListener("submit", async event => {
    event.preventDefault();
    const status = element("bridge-status");
    try {
        const record = await readFile("bridge-file");
        const envelope = await importProtocolRecord(element("bridge-protocol").value,
            element("bridge-version").value, record);
        const label = element("bridge-protocol").selectedOptions[0].textContent + " · " + envelope.commitment.slice(-8);
        protocolRecords.set(envelope.commitment, { envelope, label });
        renderAuthorityOptions();
        element("bridge-record").value = envelope.commitment;
        status.textContent = "Record wrapped locally with SHA-256 integrity commitment; source signature remains unverified and unchanged.";
    } catch (error) { status.textContent = error.message; }
});
element("bridge-export").addEventListener("click", async () => {
    const entry = protocolRecords.get(element("bridge-record").value), status = element("bridge-status");
    if (!entry) { status.textContent = "Select an imported protocol record."; return; }
    try {
        const output = await exportProtocolRecord(entry.envelope, entry.envelope.protocol, entry.envelope.protocolVersion);
        download(output, entry.envelope.protocol + "-record-unchanged.json");
        status.textContent = "Original protocol record exported unchanged. This does not assert signature validity or permission.";
    } catch (error) { status.textContent = error.message; }
});

let queenPlan;
function renderQueenPlan() {
    const container = element("queen-plan");
    if (!queenPlan) { container.replaceChildren(); return; }
    const cards = queenPlan.offspring.map(offspring => {
        const card = document.createElement("fieldset");
        const legend = document.createElement("legend"); legend.textContent = offspring.draftId;
        const nameLabel = document.createElement("label"); nameLabel.textContent = "Editable Hive identity";
        const name = document.createElement("input"); name.value = offspring.displayName; name.maxLength = 200; name.required = true;
        name.dataset.offspringName = offspring.draftId;
        const roleLabel = document.createElement("label"); roleLabel.textContent = "Specialist role";
        const role = document.createElement("select"); role.dataset.offspringRole = offspring.draftId;
        for (const value of queenRoles) role.add(new Option(value, value));
        role.value = offspring.role;
        const coopLabel = document.createElement("label"); coopLabel.textContent = "Cooperation links (select one or more)";
        const coop = document.createElement("select"); coop.multiple = true; coop.dataset.offspringCoop = offspring.draftId;
        coop.size = Math.min(4, queenPlan.offspring.length + 1);
        coop.add(new Option("Queen root", queenPlan.queen));
        for (const other of queenPlan.offspring) if (other.draftId !== offspring.draftId) coop.add(new Option(other.displayName, other.draftId));
        for (const selected of offspring.cooperatesWith) {
            const option = [...coop.options].find(item => item.value === selected); if (option) option.selected = true;
        }
        const dependencyLabel = document.createElement("label");
        dependencyLabel.textContent = "Execution prerequisites (acyclic; descriptive only)";
        const dependencies = document.createElement("select"); dependencies.multiple = true;
        dependencies.dataset.offspringDependencies = offspring.draftId;
        dependencies.size = Math.min(4, queenPlan.offspring.length);
        for (const other of queenPlan.offspring) if (other.draftId !== offspring.draftId)
            dependencies.add(new Option(other.displayName, other.draftId));
        for (const selected of offspring.executionDependencies) {
            const option = [...dependencies.options].find(item => item.value === selected); if (option) option.selected = true;
        }
        card.append(legend, nameLabel, name, roleLabel, role, coopLabel, coop, dependencyLabel, dependencies);
        return card;
    });
    const create = document.createElement("button");
    create.type = "button"; create.className = "primary"; create.textContent = "Create independent Hive identities locally";
    create.addEventListener("click", async () => {
        const status = element("queen-status"); create.disabled = true;
        try {
            for (const item of queenPlan.offspring) {
                item.displayName = container.querySelector(`[data-offspring-name="${item.draftId}"]`).value;
                item.role = container.querySelector(`[data-offspring-role="${item.draftId}"]`).value;
                const chooser = container.querySelector(`[data-offspring-coop="${item.draftId}"]`);
                item.cooperatesWith = [...chooser.selectedOptions].map(option => option.value);
                const dependencyChooser = container.querySelector(`[data-offspring-dependencies="${item.draftId}"]`);
                item.executionDependencies = [...dependencyChooser.selectedOptions].map(option => option.value);
            }
            validateQueenBeePlan(queenPlan);
            const queen = hives.get(queenPlan.queen);
            if (!queen) throw new Error("Queen root was erased; create a new local preview.");
            const family = await createQueenBeeFamily(queen, queenPlan, schema);
            for (const item of family) {
                const id = latest(item.hive).id;
                queenMetadata.set(id, { role: item.role, cooperatesWith: item.cooperatesWith });
                saveHive(item.hive);
            }
            status.textContent = `Created ${family.length} independently signed local Hives. No model or agent was activated.`;
        } catch (error) { status.textContent = error.message; }
        finally { create.disabled = false; }
    });
    container.replaceChildren(...cards, create);
}

element("queen-form").addEventListener("submit", event => {
    event.preventDefault();
    try {
        queenPlan = proposeQueenBeePlan({ queen: element("queen-root").value,
            label: element("queen-label").value, offspringCount: Number(element("queen-count").value) });
        renderQueenPlan();
        element("queen-status").textContent = "Synthetic plan ready. Reciprocal cooperation is allowed; descriptive execution prerequisites must remain acyclic. Edit identities, roles and relationships before local Hive creation.";
    } catch (error) { element("queen-status").textContent = error.message; }
});

function drawHive() {
    const canvas = element("honeycomb");
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const cells = [
        [320, 278, 139, 1], [210, 278, 41, .7], [375, 183, 41, .72], [375, 373, 41, .55],
        [465, 279, 83, .78], [524, 177, 38, .54], [524, 382, 47, .65],
        [305, 116, 42, .37], [230, 148, 33, .38], [299, 432, 44, .52],
        [164, 359, 55, .35], [166, 197, 26, .35], [577, 278, 28, .45],
        [459, 123, 24, .32], [604, 393, 21, .26], [438, 449, 26, .34]
    ];
    function hexagon(x, y, radius, opacity) {
        ctx.beginPath();
        for (let side = 0; side < 6; side++) {
            const angle = side * Math.PI / 3;
            const point = [x + radius * Math.cos(angle), y + radius * Math.sin(angle)];
            if (side === 0) ctx.moveTo(...point);
            else ctx.lineTo(...point);
        }
        ctx.closePath();
        ctx.strokeStyle = "rgba(255, 190, 83, " + opacity + ")";
        ctx.stroke();
    }
    ctx.clearRect(0, 0, 640, 560);
    for (const [x, y, radius, opacity] of cells) {
        ctx.shadowColor = "#e08b28";
        ctx.shadowBlur = radius > 80 ? 17 : 6;
        ctx.lineWidth = radius > 80 ? 1.4 : .8;
        for (const fraction of [1, .8, .6, .4, .2]) {
            hexagon(x, y, radius * fraction, opacity * (.4 + fraction * .55));
        }
        ctx.shadowBlur = 0;
        ctx.fillStyle = "#ffc678";
        ctx.fillRect(x - 1, y - 1, 2, 2);
    }
}

drawHive();
void renderProtocolAttribution();
try {
    if (!crypto.subtle) throw new Error("Open Genesis over HTTPS or localhost to use browser signing.");
    const response = await fetch("./gateway-manifest.schema.json");
    if (!response.ok) throw new Error("The Genesis schema could not be loaded.");
    schema = await response.json();
    renderAuthorityOptions();
    for (const id of ["create-button", "verify-button", "restore-button"]) element(id).disabled = false;
} catch (error) {
    element("workshop-status").textContent = error.message;
    element("verify-status").textContent = error.message;
}
