import { appendCapability, searchCapabilities } from "./capability-library.mjs";
import { inspectFamilyWindow, validateFamilyBoundary } from "./family-plan.mjs";
import { lifetimeFromPreset } from "./authority-limits.mjs";
import { appendSyntheticMemoryRecord, exportMemoryCollection, syntheticMemoryRecords, retrieveMemory, verifyMemoryCollection } from "./memory-workshop.mjs";

const $ = id => document.getElementById(id);
const presets = {
    "personal-companion": { name:"Personal Companion Hive", purpose:"Support one person's chosen tasks", resources:["urn:alvearium:memory:project"], actions:["read"], budgets:[10,4096,10], delegation:0, threshold:1, branches:1 },
    "business-department": { name:"Business Department Hive", purpose:"Coordinate one bounded department", resources:["urn:alvearium:memory:project","urn:alvearium:waggle:coordination"], actions:["read","handoff"], budgets:[100,16384,100], delegation:2, threshold:2, branches:3 },
    "research-collective": { name:"Research Collective Hive", purpose:"Share and verify research notes", resources:["urn:alvearium:memory:project","urn:alvearium:evidence:commitment"], actions:["read","write","verify"], budgets:[80,32768,200], delegation:3, threshold:2, branches:4 },
    "federated-organisation": { name:"Federated Organisation Hive", purpose:"Coordinate member Hives under scoped delegation", resources:["urn:alvearium:memory:project","urn:alvearium:waggle:coordination","urn:alvearium:evidence:commitment"], actions:["read","write","handoff","verify"], budgets:[500,65536,500], delegation:4, threshold:3, branches:4 }
};

function setView(view) {
    document.body.dataset.workshopView = view;
    document.querySelectorAll("[data-workshop-view]").forEach(button => button.setAttribute("aria-pressed", String(button.dataset.workshopView === view)));
    $("workshop-view-status").textContent = ({ simple:"Simple view: create a Hive and choose a starting blueprint.", advanced:"Advanced view: all existing authority, lineage, settings, protocol and family controls remain available.", developer:"Developer view: schemas, interop bridge, SDK and CLI discovery are visible." })[view];
}

export function bindWorkshopPresentation({ getHiveDepth = () => 0 } = {}) {
    for (const button of document.querySelectorAll("[data-workshop-view]")) button.addEventListener("click", () => setView(button.dataset.workshopView));
    $("starting-preset").addEventListener("change", () => {
        const selected = $("starting-preset").value, preset = presets[selected];
        if (!preset) return;
        $("name").value = preset.name;
        $("settings-purpose").value = preset.purpose;
        $("settings-resources").value = preset.resources.join("\n");
        $("settings-actions").value = preset.actions.join("\n");
        $("settings-budget-calls").value = preset.budgets[0]; $("settings-budget-context").value = preset.budgets[1]; $("settings-budget-receipts").value = preset.budgets[2];
        $("settings-depth").value = preset.delegation; $("settings-approval-threshold").value = preset.threshold; $("family-branching").value = preset.branches;
    });
    const query = $("capability-search");
    function renderCapabilities() {
        const area = $("capability-results"); area.replaceChildren();
        for (const item of searchCapabilities(query.value)) {
            const button = document.createElement("button"); button.type = "button"; button.textContent = `${item.id} · ${item.resource} / ${item.action}`;
            button.addEventListener("click", () => { $("settings-resources").value = appendCapability($("settings-resources").value,item.resource); $("settings-actions").value = appendCapability($("settings-actions").value,item.action); });
            area.append(button);
        }
    }
    query.addEventListener("input", renderCapabilities); renderCapabilities();
    $("capability-add").addEventListener("click", () => {
        const resource = $("capability-custom-resource").value, action = $("capability-custom-action").value;
        if (resource) $("settings-resources").value = appendCapability($("settings-resources").value,resource);
        if (action) $("settings-actions").value = appendCapability($("settings-actions").value,action);
    });
    const updateLifetime = () => {
        const lifetime = lifetimeFromPreset($("settings-lifetime").value);
        $("lifetime-preview").textContent = `${lifetime.mode === "until-revoked" ? "No automatic expiry" : "Expires " + lifetime.expiresAt}. Scope, four budget ceilings, delegation depth and approval threshold remain explicit.`;
    };
    $("settings-lifetime").addEventListener("change", updateLifetime); updateLifetime();
    $("family-inspect").addEventListener("click", () => {
        try { const root=$("queen-root").value,depth=getHiveDepth(root); if(!root||depth===null)throw new Error("Select a local Queen root before planning."); const identityDepth=Number($("settings-lineage-depth").value),generations=Number($("family-generations").value),branching=Number($("family-branching").value); validateFamilyBoundary({identityDepth,delegationDepth:Number($("experimental-delegation-depth").value),approvalThreshold:Number($("settings-approval-threshold").value),branching,resourceCeiling:Number($("experimental-compute-budget").value),currentDepth:depth}); if(generations>identityDepth-depth-1)throw new Error("Family plan exceeds the separately configured total identity lineage depth."); const plan = inspectFamilyWindow({ generations, branching, offset:Number($("family-offset").value), limit:Number($("family-preview-size").value), root, existingDepth:depth }); $("family-plan-output").textContent = JSON.stringify({ existingDepth:depth, configuredIdentityDepth:identityDepth, ...plan },null,2); }
        catch (error) { $("family-plan-output").textContent = error.message; }
    });
    const records = syntheticMemoryRecords(); let lastExport = null;
    const options = () => ({ query:$("memory-query").value, principal:$("memory-principal").value, role:$("memory-role").value, budget:Number($("memory-context-budget").value) });
    $("memory-search").addEventListener("click", () => { try { $("memory-output").textContent = JSON.stringify({ reviewDate:$("memory-review-date").value || null, ...retrieveMemory(records,{...options(),includeStale:true,retentionPolicy:$("memory-retention").value}) },null,2); } catch(error) { $("memory-output").textContent = error.message; } });
    $("memory-context").addEventListener("click", () => { try { $("memory-output").textContent = JSON.stringify(retrieveMemory(records,{...options(),query:"",includeStale:false,retentionPolicy:$("memory-retention").value}),null,2); } catch(error) { $("memory-output").textContent=error.message; } });
    $("memory-add").addEventListener("click", async () => { try { const result=await appendSyntheticMemoryRecord(records,{ principal:$("memory-principal").value, role:$("memory-role").value, visibility:$("memory-visibility").value, kind:$("memory-kind").value, title:$("memory-title").value, body:$("memory-body").value, reviewAfter:$("memory-review-date").value || "2099-01-01" }); $("memory-output").textContent=result.duplicate ? "Duplicate record omitted." : `Synthetic ${result.record.kind} added with ${result.record.commitment}`; } catch(error) { $("memory-output").textContent=error.message; } });
    $("memory-export").addEventListener("click", async () => { try { lastExport = await exportMemoryCollection(records,options()); const url=URL.createObjectURL(new Blob([JSON.stringify(lastExport,null,2)],{type:"application/json"})); const a=document.createElement("a"); a.href=url; a.download="synthetic-memory-collection.json"; a.click(); setTimeout(()=>URL.revokeObjectURL(url),10000); $("memory-output").textContent = `Synthetic collection exported: ${lastExport.commitment}`; } catch(error) { $("memory-output").textContent=error.message; } });
    $("memory-verify").addEventListener("click", async () => { try { if(!lastExport) throw new Error("Export the synthetic collection first."); $("memory-output").textContent=JSON.stringify(await verifyMemoryCollection(lastExport),null,2); } catch(error) { $("memory-output").textContent=error.message; } });
    for (const [id, field] of Object.entries({"starting-preset":"blueprint.profile","name":"manifest.displayName","parent":"manifest.parent","active":"workshop.selectedGateway","authority-issuer":"issuer.gateway","authority-subject":"subject.gateway","authority-purpose":"purpose","authority-resource":"scope.resources[]","authority-action":"scope.actions[]","authority-expiry":"lifetime.fixed.expiresAt","authority-depth":"delegation.remainingDepth","authority-parent":"delegation.parentCommitment","authority-record":"authority.commitment","settings-root":"trustAnchor.gateway","settings-issuer":"issuerGateway","settings-subject":"subjectGateway","settings-parent":"parentCommitment","settings-purpose":"purpose","settings-resources":"scope.resources[]","settings-actions":"scope.actions[]","settings-budget-calls":"budget.invocations","settings-budget-context":"budget.contextBytes","settings-budget-receipts":"budget.receiptRecords","settings-context-public":"context.public","settings-context-synthetic":"context.syntheticPrivate","settings-depth":"delegationDepth","settings-approval":"approvalRequired","settings-expiry":"expiresAt","settings-lifetime":"alv-authority-limits-v0.2-experimental.lifetime","settings-lineage-depth":"genesis.maxDepth","settings-approval-threshold":"governance.approvalThreshold","experimental-delegation-depth":"authority.delegationDepth","experimental-compute-budget":"budget.computationalUnits","authority-limits-record":"authorityLimits.commitment","queen-root":"queen.gateway","queen-label":"queenBee.label","queen-count":"offspring.count","family-generations":"family.identityDepth","family-branching":"family.branchingFactor","family-offset":"family.inspectOffset","family-preview-size":"family.previewLimit","bridge-protocol":"protocol.id","bridge-version":"protocol.version","bridge-file":"protocol.record","bridge-record":"protocol.commitment","restore-package":"genesis.publicPackage","restore-key":"genesis.privateBackup","public-package":"genesis.publicPackage","capability-search":"capabilityLibrary.query","capability-custom-resource":"scope.resources[]","capability-custom-action":"scope.actions[]","memory-principal":"memory.principal","memory-role":"memory.role","memory-visibility":"memory.visibility","memory-context-budget":"memory.contextBudgetTokens","memory-retention":"memory.retentionPolicy","memory-review-date":"review_after","memory-query":"selectiveRetrieval.query","memory-identity":"memory.genesisGateway","memory-authority-record":"memory.authorityCommitment","memory-kind":"record.kind","memory-title":"record.title","memory-body":"record.summary","blueprint-kind":"blueprint.kind","blueprint-label":"blueprint.label","blueprint-purpose":"blueprint.purpose","blueprint-identity-depth":"blueprint.identityDepth","blueprint-delegation-depth":"blueprint.delegationDepth","blueprint-approval-threshold":"blueprint.approvalThreshold","blueprint-branching":"blueprint.branching","blueprint-resource-ceiling":"blueprint.resourceCeiling","blueprint-offspring":"blueprint.offspring"})) {
        const target = $(id); if (!target) continue;
        const help=document.createElement("small"); help.className="field-canonical"; help.innerHTML=`<em>${field}</em>`; target.insertAdjacentElement("afterend",help);
    }
    setView("simple");
}
