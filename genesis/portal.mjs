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

import { bindWorkshopPresentation } from "./workshop-presentation.mjs";
import { issueAuthorityLimits, verifyAuthorityLimits, lifetimeFromPreset } from "./authority-limits.mjs";
import { signOrganisationalBlueprint, verifyOrganisationalBlueprint, inspectBlueprint } from "./organisational-blueprint.mjs";
import { verifyMemoryPrincipalBinding } from "./memory-workshop.mjs";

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

const authorityLimitsRecords = new Map();
const authorityLimitsRevocations = new Set();
const blueprintRecords = new Map();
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
    for (const id of ["settings-root", "settings-issuer", "settings-subject", "queen-root", "memory-identity"]) {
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
    const memoryAuthoritySelect=element("memory-authority-record"),priorMemoryAuthority=memoryAuthoritySelect.value;
    memoryAuthoritySelect.replaceChildren(...(settingsRecords.size?[...settingsRecords].map(([id,r])=>new Option(r.label,id)):[new Option("No signed settings records","")]));
    if(settingsRecords.has(priorMemoryAuthority))memoryAuthoritySelect.value=priorMemoryAuthority;
    const limitsSelect = element("authority-limits-record"), priorLimits = limitsSelect.value;
    limitsSelect.replaceChildren(...(authorityLimitsRecords.size
        ? [...authorityLimitsRecords].map(([id, record]) => new Option(record.label, id))
        : [new Option("No experimental profiles", "")]));
    if (authorityLimitsRecords.has(priorLimits)) limitsSelect.value = priorLimits;
    const blueprintSelect=element("blueprint-record"),priorBlueprint=blueprintSelect.value;
    blueprintSelect.replaceChildren(...(blueprintRecords.size?[...blueprintRecords].map(([id,r])=>new Option(r.label,id)):[new Option("No signed blueprints","")]));
    if(blueprintRecords.has(priorBlueprint))blueprintSelect.value=priorBlueprint;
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
        element("genome-output").textContent = JSON.stringify({ genome: activeGenome, verification }, null, 2);
        element("genome-status").textContent = "Genome signed and verified. It declares constitutional constraints; it grants no executable authority.";
    } catch (error) { element("genome-status").textContent = error.message; }
});

element("genome-propose-amendment").addEventListener("click", async () => {
    try {
        if (!activeGenome) throw new Error("Create or load a Genome in this tab first.");
        const policies = structuredClone(activeGenome.policies);
        policies[0].constraints = JSON.parse(element("genome-amend-constraints").value);
        genomeAmendment = await proposeGenomeAmendment(activeGenome, policies, {
            eligiblePrincipals: selectedIds("genome-eligible"), consentThreshold: Number(element("genome-policy-threshold").value) });
        genomeConsents.clear();
        element("genome-output").textContent = JSON.stringify({ amendmentProposal: genomeAmendment, consents: [] }, null, 2);
        element("genome-status").textContent = "Amendment proposal committed. It takes effect only after the configured eligible signers consent and the new Genome is signed.";
    } catch (error) { element("genome-status").textContent = error.message; }
});

element("genome-consent").addEventListener("click", async () => {
    try {
        if (!genomeAmendment) throw new Error("Propose a Genome amendment first.");
        const signer = hives.get(element("genome-consenting-hive").value);
        if (!signer) throw new Error("Select a local consenting Hive.");
        const consent = await signGenomeConsent(genomeAmendment, signer, schema);
        genomeConsents.set(consent.principal, consent);
        element("genome-output").textContent = JSON.stringify({ amendmentProposal: genomeAmendment, consents: [...genomeConsents.values()] }, null, 2);
        element("genome-status").textContent = `${genomeConsents.size} signed consent(s) recorded; no governance action was executed.`;
    } catch (error) { element("genome-status").textContent = error.message; }
});

element("genome-apply-amendment").addEventListener("click", async () => {
    try {
        if (!activeGenome || !genomeAmendment) throw new Error("A verified Genome and amendment proposal are required.");
        const consentBundles = hivesFor([...genomeConsents.keys()]).map(hive => ({ bundle: hive.bundle }));
        const signers = hivesFor(selectedIds("genome-signers"));
        activeGenome = await applyGenomeAmendment({ genome: activeGenome,
            priorSignerBundles: hivesFor(activeGenome.signatures.map(item => item.signerGateway)).map(hive => ({ bundle: hive.bundle })),
            proposal: genomeAmendment, consents: [...genomeConsents.values()], consentBundles, signers, schema });
        const verification = await verifyGenome(activeGenome, signers.map(hive => ({ bundle: hive.bundle })), schema, { consentBundles });
        genomeRecords.set(activeGenome.commitment, activeGenome);
        element("genome-output").textContent = JSON.stringify({ genome: activeGenome, verification }, null, 2);
        element("genome-status").textContent = "Amended Genome is signed and verified against its prior commitment and signed consent records.";
    } catch (error) { element("genome-status").textContent = error.message; }
});

async function readFile(input) {
    const file = element(input).files[0];
    if (!file || file.size > maxFileBytes) throw new Error("Choose a JSON file up to 256 KiB.");
    return parseFile(await file.text());
}

function download(value, label) {
    const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = label;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

function task(id, event, buttonId, statusId, run) {
    element(id).addEventListener(event, async event => {
        event.preventDefault();
        const button = element(buttonId);
        if (button.disabled) return;
        const controls = statusId === "verify-status" ? [button] : workshopControls;
        for (const control of controls) control.disabled = true;
        const status = element(statusId);
        status.textContent = "Working…";
        try { status.textContent = await run(); }
        catch (error) { status.textContent = error.message; }
        finally { for (const control of controls) control.disabled = false; }
    });
}

task("create", "submit", "create-button", "workshop-status", async () => {
    const parent = hives.get(element("parent").value);
    const hive = await createGateway(element("name").value, schema, parent);
    saveHive(hive);
    return parent ? "Child Hive created and lineage verified." : "Independent Hive created and signature verified.";
});
task("restore", "submit", "restore-button", "workshop-status", async () => {
    const [bundle, backup] = await Promise.all([readFile("restore-package"), readFile("restore-key")]);
    saveHive(await restoreKey(bundle, backup, schema));
    element("restore").reset();
    return "Hive restored. You can now sign with its key.";
});
task("verify-form", "submit", "verify-button", "verify-status", async () => {
    element("verified-lineage").replaceChildren();
    const bundle = await readFile("public-package");
    await verifyBundle(bundle, schema);
    renderLineage("verified-lineage", bundle.chain);
    return bundle.chain.length > 1 ? "Manifest signatures and lineage verified." : "Independent root signature verified.";
});
task("backup", "click", "backup", "workshop-status", async () => {
    const hive = current();
    download(await exportKey(hive), "hive-" + latest(hive).id.slice(11, 23) + "-PRIVATE.json");
    return "Private backup exported. Keep this file to yourself.";
});
element("active").addEventListener("change", renderHive);
element("erase").addEventListener("click", () => {
    const manifest = latest(current());
    eraseDialog.dataset.hiveId = manifest.id;
    element("erase-name").textContent = manifest.displayName || "Hive";
    element("erase-id").textContent = manifest.id;
    eraseDialog.showModal();
});
element("cancel-erase").addEventListener("click", () => eraseDialog.close());
eraseDialog.addEventListener("close", () => {
    if (eraseDialog.open) return;
    delete eraseDialog.dataset.hiveId;
    element("erase-name").textContent = "";
    element("erase-id").textContent = "";
});
element("confirm-erase").addEventListener("click", () => {
    const id = eraseDialog.dataset.hiveId;
    eraseAuthorityForHive(authorityRecords, authorityRevocations, id);
    eraseAdvancedSettingsForHive(settingsRecords, settingsRevocations, trustedRoots, id);
    for (const [commitment, record] of authorityLimitsRecords) {
        if (record.issuerId === id || record.subjectId === id) {
            authorityLimitsRecords.delete(commitment);
            authorityLimitsRevocations.delete(commitment);
        }
    }
    queenMetadata.delete(id);
    if (!eraseHive(hives, grants, id)) {
        eraseDialog.close();
        return;
    }
    renderAuthorityOptions();
    for (const selector of ["active", "parent"]) {
        const field = element(selector);
        const option = Array.from(field.options).find(option => option.value === id);
        const wasSelected = field.value === id;
        option?.remove();
        if (wasSelected && field.options.length) field.selectedIndex = 0;
    }
    eraseDialog.close();
    renderHive();
    element("workshop-status").textContent = "Hive and its associated grants erased from this workshop.";
    element(current() ? "active" : "name").focus();
});

element("authority-limits-issue").addEventListener("click", async () => {
    const status = element("authority-limits-status");
    try {
        const issuer = hives.get(element("settings-issuer").value), subject = hives.get(element("settings-subject").value);
        if (!issuer || !subject) throw new Error("Select an issuer and subject Hive in Advanced Settings first.");
        const issuerId = latest(issuer).id, subjectId = latest(subject).id;
        if (!trustedRoots.has(issuerId)) throw new Error("Explicitly trust this issuer Hive in this tab before issuing the experimental limits profile.");
        const now = new Date();
        const envelope = await issueAuthorityLimits({
            issuer, subject: subjectId, purpose: element("settings-purpose").value,
            resources: parseLines("settings-resources"), actions: parseLines("settings-actions"),
            budgets: { invocations:Number(element("settings-budget-calls").value), contextBytes:Number(element("settings-budget-context").value), receiptRecords:Number(element("settings-budget-receipts").value), computationalUnits:Number(element("experimental-compute-budget").value) },
            delegationDepth:Number(element("experimental-delegation-depth").value), approvalThreshold:Number(element("settings-approval-threshold").value),
            lifetime:lifetimeFromPreset(element("settings-lifetime").value, now.toISOString()), trustedRoot:trustedRoots.get(issuerId), schema, now:now.getTime()
        });
        envelope.commitment && authorityLimitsRecords.set(envelope.commitment,{ envelope, issuerHive:issuer, issuerId, subjectId, label:`${latest(issuer).displayName || "Hive"} → ${latest(subject).displayName || "Hive"} · ${envelope.commitment.slice(-8)}` });
        renderAuthorityOptions(); element("authority-limits-record").value=envelope.commitment;
        status.textContent=`Signed ${envelope.profile}. Scope, budgets, delegation depth and approval threshold remain bounded. No action was executed.`;
        download(envelope,"experimental-authority-limits-"+envelope.commitment.slice(-12)+".json");
    } catch(error) { status.textContent=error.message; }
});

element("authority-limits-verify").addEventListener("click", async () => {
    const record=authorityLimitsRecords.get(element("authority-limits-record").value), status=element("authority-limits-status");
    if(!record) { status.textContent="Select a local experimental authority profile."; return; }
    try { const result=await verifyAuthorityLimits(record.envelope,record.issuerHive,{schema,trustedRoot:trustedRoots.get(record.issuerId),revoked:authorityLimitsRevocations}); status.textContent=`Experimental signature and integrity verified. ${result.untilRevoked ? "Lifetime: until local revocation." : "Fixed expiry: "+result.expiresAt}. No action was executed.`; }
    catch(error) { status.textContent=error.message; }
});
element("authority-limits-revoke").addEventListener("click", () => {
    const record=authorityLimitsRecords.get(element("authority-limits-record").value), status=element("authority-limits-status");
    if(!record) { status.textContent="Select a local experimental authority profile."; return; }
    authorityLimitsRevocations.add(record.envelope.commitment);
    status.textContent="Revocation recorded in this tab only. It is not network-wide revocation.";
});

element("blueprint-kind").addEventListener("change",()=>{element("blueprint-offspring").value=element("blueprint-kind").value==="root"?"[]":"[{\"displayName\":\"Research Hive\",\"role\":\"verification-steward\",\"cooperatesWith\":[],\"executionDependencies\":[]}]";});
element("blueprint-sign").addEventListener("click",async()=>{
    const status=element("blueprint-status");
    try{
        const issuer=hives.get(element("settings-issuer").value);if(!issuer)throw new Error("Select an issuing Hive in Advanced Settings.");
        const id=latest(issuer).id;if(!trustedRoots.has(id))throw new Error("Explicitly trust this issuing Hive in this tab first.");
        const offspring=JSON.parse(element("blueprint-offspring").value);
        const blueprint=await signOrganisationalBlueprint(issuer,{kind:element("blueprint-kind").value,label:element("blueprint-label").value,purpose:element("blueprint-purpose").value,
            identityDepth:Number(element("blueprint-identity-depth").value),delegationDepth:Number(element("blueprint-delegation-depth").value),approvalThreshold:Number(element("blueprint-approval-threshold").value),branching:Number(element("blueprint-branching").value),resourceCeiling:Number(element("blueprint-resource-ceiling").value),offspring});
        blueprintRecords.set(blueprint.commitment,{blueprint,issuerHive:issuer,label:blueprint.label+" · "+blueprint.commitment.slice(-8)});renderAuthorityOptions();element("blueprint-record").value=blueprint.commitment;
        status.textContent="Declarative blueprint signed. It contains no executable script and does not create Hives.";download(blueprint,"alvearium-blueprint-"+blueprint.commitment.slice(-12)+".json");
    }catch(error){status.textContent=error.message;}
});
element("blueprint-verify").addEventListener("click",async()=>{const record=blueprintRecords.get(element("blueprint-record").value),status=element("blueprint-status");if(!record){status.textContent="Select a signed local blueprint.";return;}try{const result=await verifyOrganisationalBlueprint(record.blueprint,record.issuerHive);status.textContent=`${result.kind} blueprint signature and commitment verified. No organisational change was executed.`;}catch(error){status.textContent=error.message;}});
element("blueprint-apply").addEventListener("click",()=>{const record=blueprintRecords.get(element("blueprint-record").value),status=element("blueprint-status");if(!record){status.textContent="Select a signed local blueprint.";return;}try{const value=inspectBlueprint(record.blueprint);element("name").value=value.label;element("starting-preset").value="custom";element("settings-purpose").value=value.purpose;element("settings-depth").value=Math.min(3,value.limits.delegationDepth);element("experimental-delegation-depth").value=value.limits.delegationDepth;element("settings-approval-threshold").value=value.limits.approvalThreshold;element("family-generations").value=value.limits.identityDepth;element("family-branching").value=value.limits.branching;element("queen-label").value=value.label;element("queen-count").value=Math.max(1,Math.min(3,value.offspring.length||1));status.textContent="Blueprint values copied into editable controls. Review every field before creating anything.";}catch(error){status.textContent=error.message;}});
element("blueprint-export").addEventListener("click",()=>{const record=blueprintRecords.get(element("blueprint-record").value);if(record)download(record.blueprint,"alvearium-blueprint-"+record.blueprint.commitment.slice(-12)+".json");else element("blueprint-status").textContent="Select a signed local blueprint.";});
element("memory-bind").addEventListener("click",async()=>{
    const status=element("memory-output"),record=settingsRecords.get(element("memory-authority-record").value),hive=hives.get(element("memory-identity").value);
    try{
        if(!record||!hive)throw new Error("Select a local Genesis Hive and signed Advanced Settings record.");
        const binding=await verifyMemoryPrincipalBinding({principal:element("memory-principal").value,hive,settingsRecord:record,trustedRoot:trustedRoots.get(record.rootId),schema,
            resolveParent:commitment=>{const parent=settingsRecords.get(commitment);return parent?{settings:parent.settings,issuer:parent.issuerHive,subjectHive:parent.subjectHive}:null;},humanAttested:element("memory-human-attestation").checked,revoked:settingsRevocations});
        status.textContent=JSON.stringify(binding,null,2);
    }catch(error){status.textContent=error.message;}
});
element("download").addEventListener("click", () => {
    const hive = current();
    download(hive.bundle, "hive-" + latest(hive).id.slice(11, 23) + "-public.json");
});
task("grant", "click", "grant", "grant-status", async () => {
    const child = current();
    const childId = latest(child).id;
    const parent = hives.get(chainOf(child).at(-2).manifest.id);
    grants.set(childId, await issueGrant(parent, childId));
    return "Parent granted this child permission to read its status for 15 minutes.";
});
task("read-status", "click", "read-status", "grant-status", async () => {
    const child = current();
    const grant = grants.get(latest(child).id);
    if (!grant) throw new Error("Access denied. This child needs an explicit grant from its parent.");
    return await readStatus(grant, hives.get(chainOf(child).at(-2).manifest.id).bundle, child, schema);
});

element("authority-form").addEventListener("submit", async event => {
    event.preventDefault();
    const status = element("authority-status");
    const button = element("authority-issue");
    button.disabled = true;
    status.textContent = "Validating local authority…";
    try {
        const issuer = hives.get(element("authority-issuer").value);
        const subject = hives.get(element("authority-subject").value);
        if (!issuer || !subject) throw new Error("Create or restore both issuing and subject Hives first.");
        if (latest(issuer).id === latest(subject).id) throw new Error("Issuer and subject must be different Hives.");
        const parentId = element("authority-parent").value;
        const parentEntry = parentId ? authorityRecords.get(parentId) : null;
        if (parentId && !parentEntry) throw new Error("The selected parent grant is unavailable.");
        const now = new Date();
        const expiresAt = new Date(now.getTime() + Number(element("authority-expiry").value) * 60_000).toISOString();
        const depth = Number(element("authority-depth").value);
        const envelope = await issueAuthorityEnvelope({
            issuer, subjectId: latest(subject).id, purpose: element("authority-purpose").value,
            resources: [element("authority-resource").value], actions: [element("authority-action").value],
            issuedAt: now.toISOString(), notBefore: now.toISOString(), expiresAt,
            delegationAllowed: depth > 0, delegationDepth: depth,
            parentEnvelope: parentEntry ? { envelope: parentEntry.envelope, subjectHive: parentEntry.subjectHive } : null,
            parentIssuer: parentEntry?.issuerHive ?? null, schema, now: now.getTime(), revoked: authorityRevocations
        });
        if (hives.get(latest(issuer).id) !== issuer || hives.get(latest(subject).id) !== subject) {
            throw new Error("A participating Hive was erased during signing; no local record was retained.");
        }
        const commitment = envelope.commitment;
        authorityRecords.set(commitment, {
            envelope, issuerHive: issuer, subjectHive: subject, issuerId: latest(issuer).id,
            subjectId: latest(subject).id,
            parentCommitment: parentEntry?.envelope.commitment ?? null,
            label: (latest(issuer).displayName || "Hive") + " → " + (latest(subject).displayName || "Hive") + " · " + commitment.slice(-8)
        });
        renderAuthorityOptions();
        element("authority-record").value = commitment;
        status.textContent = "Envelope signed. Purpose, scope, expiry, delegation bounds and SHA-256 commitment recorded locally. No action was executed.";
    } catch (error) { status.textContent = error.message; }
    finally { button.disabled = false; }
});

element("authority-verify").addEventListener("click", async () => {
    const record = authorityRecords.get(element("authority-record").value);
    const status = element("authority-status");
    if (!record) { status.textContent = "Select a local authority envelope."; return; }
    try {
        const result = await verifyAuthorityChain(record.envelope, record.issuerHive, {
            schema, revoked: authorityRevocations,
            resolveParent: commitment => {
                const parent = authorityRecords.get(commitment);
                return parent ? { envelope: parent.envelope, issuer: parent.issuerHive } : null;
            }
        });
        status.textContent = "Signature and SHA-256 commitment verified. Purpose: " + result.claims.purpose + ". Expires: " + result.claims.expiresAt + ". No action was executed.";
    } catch (error) { status.textContent = error.message; }
});

element("authority-revoke").addEventListener("click", () => {
    const record = authorityRecords.get(element("authority-record").value);
    const status = element("authority-status");
    if (!record) { status.textContent = "Select a local authority envelope."; return; }
    const entry = simulateRevocation(record.envelope);
    authorityRevocations.add(entry.commitment);
    status.textContent = "Local revocation simulated at " + entry.revokedAt + ". It is not a network revocation.";
});

element("settings-trust").addEventListener("click", async () => {
    const status = element("settings-trust-status");
    const hive = hives.get(element("settings-root").value);
    if (!hive) { status.textContent = "Create or restore a Hive before trusting it."; return; }
    try {
        const anchor = await trustRootLocally(hive, schema, { humanConfirmed: true });
        trustedRoots.set(anchor.gateway, anchor);
        status.textContent = "This Hive is now an explicit local trust anchor for this tab. No other Hive or network trusts it.";
    } catch (error) { status.textContent = error.message; }
});

function parseLines(id) {
    const lines = element(id).value.split(/\r?\n/u).map(value => value.trim()).filter(Boolean);
    return [...new Set(lines)];
}

element("settings-form").addEventListener("submit", async event => {
    event.preventDefault();
    const button = element("settings-issue"), status = element("settings-status");
    button.disabled = true;
    status.textContent = "Checking trusted root and attenuation limits…";
    try {
        const issuer = hives.get(element("settings-issuer").value);
        const subject = hives.get(element("settings-subject").value);
        if (!issuer || !subject) throw new Error("Select both an issuer Hive and an independent subject Hive.");
        const parentId = element("settings-parent").value;
        const parentRecord = parentId ? settingsRecords.get(parentId) : null;
        if (parentId && !parentRecord) throw new Error("The selected parent settings are unavailable.");
        const anchor = parentRecord ? trustedRoots.get(parentRecord.rootId) : trustedRoots.get(latest(issuer).id);
        if (!anchor) throw new Error("Explicitly trust the root first, or select settings rooted in a trusted Hive.");
        const now = new Date();
        const parent = parentRecord ? {
            settings: parentRecord.settings, subjectHive: parentRecord.subjectHive,
            resolveParent: commitment => {
                const record = settingsRecords.get(commitment);
                return record ? { settings: record.settings, issuer: record.issuerHive, subjectHive: record.subjectHive } : null;
            }
        } : null;
        const settings = await issueAdvancedSettings({
            issuer, subjectHive: subject, subjectId: latest(subject).id, trustedRoot: anchor,
            purpose: element("settings-purpose").value,
            scope: { resources: parseLines("settings-resources"), actions: parseLines("settings-actions") },
            budget: { invocations: Number(element("settings-budget-calls").value),
                contextBytes: Number(element("settings-budget-context").value), receiptRecords: Number(element("settings-budget-receipts").value) },
            context: { public: element("settings-context-public").checked,
                syntheticPrivate: element("settings-context-synthetic").checked, secret: false },
            delegationDepth: Number(element("settings-depth").value),
            approvalRequired: element("settings-approval").checked,
            issuedAt: now.toISOString(), expiresAt: new Date(now.getTime() + Number(element("settings-expiry").value) * 60_000).toISOString(),
            parent, parentIssuer: parentRecord?.issuerHive ?? null, schema, now: now.getTime(), revoked: settingsRevocations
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

bindWorkshopPresentation({ getHiveDepth: id => hives.has(id) ? chainOf(hives.get(id)).length - 1 : null });
element("starting-preset").dispatchEvent(new Event("change"));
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
