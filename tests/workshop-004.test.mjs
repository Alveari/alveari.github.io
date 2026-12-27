import test from "node:test";
import assert from "node:assert/strict";
import { capabilityLibrary, searchCapabilities, appendCapability } from "../genesis/capability-library.mjs";
import { countFamilyNodes, inspectFamilyWindow, validateFamilyBoundary } from "../genesis/family-plan.mjs";
import { createRecursiveQueenBeeFamily, proposeRecursiveQueenBeePlan } from "../genesis/queen-bee.mjs";
import { lifetimeFromPreset, issueAuthorityLimits, verifyAuthorityLimits } from "../genesis/authority-limits.mjs";
import { createGateway } from "../genesis/profile.mjs";
import { appendSyntheticMemoryRecord, exportMemoryCollection, memoryRoleSet, retrieveMemory, syntheticMemoryRecords, verifyMemoryCollection } from "../genesis/memory-workshop.mjs";
import { readFile } from "node:fs/promises";
import { signOrganisationalBlueprint, verifyOrganisationalBlueprint, validateBlueprintDraft } from "../genesis/organisational-blueprint.mjs";
import { issueAdvancedSettings, trustRootLocally } from "../genesis/settings.mjs";
import { verifyMemoryPrincipalBinding } from "../genesis/memory-workshop.mjs";

const schema=JSON.parse(await readFile(new URL("../genesis/gateway-manifest.schema.json",import.meta.url)));
const id="urn:sha256:"+"a".repeat(64);

test("capability library search is extensible and arbitrary custom identifiers survive",()=>{
    assert.ok(capabilityLibrary.length>=7);
    assert.equal(searchCapabilities("knowledge").length,3);
    assert.equal(appendCapability("urn:one","urn:custom:thing"),"urn:one\nurn:custom:thing");
    assert.equal(appendCapability("urn:one\nurn:custom:thing","urn:custom:thing"),"urn:one\nurn:custom:thing");
});

test("lazy family inspection counts exponentially without materializing the population",()=>{
    assert.equal(countFamilyNodes(5,3),363);
    const plan=inspectFamilyWindow({generations:12,branching:3,offset:500,limit:10,root:id});
    assert.equal(plan.nodes.length,10); assert.ok(plan.total>100000); assert.ok(plan.nodes.every(node=>node.materialized===false));
    assert.throws(()=>countFamilyNodes(31,8),/safe/);
    assert.throws(()=>countFamilyNodes(32,1),/32-generation/);
    assert.throws(()=>countFamilyNodes(2,2,31),/32-generation/);
});

test("lineage, delegation, approval and resource ceilings remain independent",()=>{
    assert.equal(validateFamilyBoundary({identityDepth:32,delegationDepth:8,approvalThreshold:5,branching:8,resourceCeiling:1000,currentDepth:1}),true);
    assert.throws(()=>validateFamilyBoundary({identityDepth:1,delegationDepth:0,approvalThreshold:1,branching:1,resourceCeiling:0,currentDepth:1}),/lineage/);
    assert.throws(()=>validateFamilyBoundary({identityDepth:2,delegationDepth:9,approvalThreshold:1,branching:1,resourceCeiling:0}),/Delegation/);
});

test("Queen Bee creation cannot exceed the Genesis package's 32-record lineage ceiling",async()=>{
    const queen=id,plan=proposeRecursiveQueenBeePlan({queen,label:"Boundary",generations:2,offspringPerHive:1});
    const fake={bundle:{chain:Array.from({length:31},(_,i)=>({manifest:{id:i===30?id:`urn:sha256:${String(i).padStart(64,"0")}`}}))}};
    await assert.rejects(createRecursiveQueenBeeFamily(fake,plan,schema),/maximum lineage depth/);
});

test("experimental until-revoked profile stays scope and budget bounded and uses its own signature context",async()=>{
    const root=await createGateway("Experimental root",schema), child=await createGateway("Subject",schema);
    const now=Date.parse("2026-12-28T00:00:00Z");
    const lifetime=lifetimeFromPreset("until-revoked",new Date(now).toISOString()), trustedRoot=await trustRootLocally(root,schema,{humanConfirmed:true});
    assert.equal(lifetime.expiresAt,null);
    const profile=await issueAuthorityLimits({issuer:root,subject:child.bundle.chain.at(-1).manifest.id,purpose:"bounded test",resources:["urn:r"],actions:["read"],budgets:{invocations:1,contextBytes:512,receiptRecords:1,computationalUnits:8},delegationDepth:2,approvalThreshold:1,lifetime,trustedRoot,schema,now});
    assert.equal((await verifyAuthorityLimits(profile,root,{schema,trustedRoot,now})).untilRevoked,true);
    await assert.rejects(verifyAuthorityLimits(profile,root,{schema,trustedRoot,now,revoked:new Set([profile.commitment])}),/revoked/);
    const widened=structuredClone(profile); widened.budgets.computationalUnits=Number.MAX_SAFE_INTEGER+1;
    await assert.rejects(verifyAuthorityLimits(widened,root,{schema,trustedRoot,now}),/bounded/);
    const short=await issueAuthorityLimits({issuer:root,subject:child.bundle.chain.at(-1).manifest.id,purpose:"bounded test",resources:["urn:r"],actions:["read"],budgets:{invocations:1,contextBytes:512,receiptRecords:1,computationalUnits:8},delegationDepth:0,approvalThreshold:1,lifetime:lifetimeFromPreset("15m",new Date(now).toISOString()),trustedRoot,schema,now});
    await assert.rejects(verifyAuthorityLimits(short,root,{schema,trustedRoot,now:now+16*60_000}),/expired/);
});

test("synthetic memory retrieval respects visibility, staleness, context budget and role writes",async()=>{
    const records=syntheticMemoryRecords();
    const ordinary=retrieveMemory(records,{principal:"reviewer",role:"project-member",budget:500});
    assert.ok(!ordinary.records.some(record=>record.visibility==="confidential"));
    assert.ok(!ordinary.records.some(record=>record.id==="m-research"));
    const confidential=retrieveMemory(records,{principal:"confidential-curator",role:"confidential-reader",budget:500});
    assert.ok(confidential.records.some(record=>record.id==="m-handover"));
    await assert.rejects(appendSyntheticMemoryRecord(records,{principal:"reviewer",role:"project-member",kind:"approval",visibility:"internal",title:"Denied",body:"No"}),/cannot write/);
    const result=await appendSyntheticMemoryRecord(records,{principal:"reviewer",role:"memory-approver",kind:"approval",visibility:"internal",title:"Synthetic approval",body:"Documentation only"});
    assert.equal(result.duplicate,false); assert.equal(result.record.kind,"approval");
    assert.ok(memoryRoleSet("reviewer","memory-approver").includes("memory-approver"));
});

test("synthetic memory export commitment detects record tampering",async()=>{
    const bundle=await exportMemoryCollection(syntheticMemoryRecords(),{principal:"codex",role:"project-member",budget:4000});
    assert.equal((await verifyMemoryCollection(bundle)).valid,true);
    const tampered=structuredClone(bundle); tampered.records[0].body+=" altered";
    await assert.rejects(verifyMemoryCollection(tampered),/integrity mismatch/);
});

test("custom root and Queen Bee blueprints are signed, data-only, and reject executable or malformed fields",async()=>{
    const root=await createGateway("Blueprint signer",schema);
    const queen=await signOrganisationalBlueprint(root,{kind:"queen-bee",label:"Research collective",purpose:"Bounded research coordination",identityDepth:8,delegationDepth:2,approvalThreshold:2,branching:3,resourceCeiling:1000,offspring:[{displayName:"Verifier",role:"verification-steward",cooperatesWith:[],executionDependencies:[]}]});
    assert.equal((await verifyOrganisationalBlueprint(queen,root)).valid,true);
    await assert.rejects(verifyOrganisationalBlueprint({...queen,label:"Changed"},root),/commitment/);
    assert.throws(()=>validateBlueprintDraft({kind:"root",label:"Root",purpose:"bounded",identityDepth:8,delegationDepth:0,approvalThreshold:1,branching:1,resourceCeiling:1,offspring:[],script:"alert(1)"}),/executable/);
    assert.throws(()=>validateBlueprintDraft({kind:"root",label:"Root",purpose:"bounded",identityDepth:8,delegationDepth:0,approvalThreshold:1,branching:1,resourceCeiling:1,offspring:[{displayName:"one",role:"navigator",cooperatesWith:[],executionDependencies:[]}]}),/root blueprint/);
});

test("memory principal preview verifies Genesis and scoped authority but does not authenticate a process or grant role",async()=>{
    const root=await createGateway("Memory root",schema),child=await createGateway("Memory principal Hive",schema,root),trustedRoot=await trustRootLocally(root,schema,{humanConfirmed:true});
    const settings=await issueAdvancedSettings({issuer:root,subjectHive:child,subjectId:child.bundle.chain.at(-1).manifest.id,trustedRoot,purpose:"Scoped synthetic memory use",scope:{resources:["urn:alvearium:memory:project"],actions:["read","write"]},budget:{invocations:1,contextBytes:512,receiptRecords:1},context:{public:true,syntheticPrivate:false,secret:false},delegationDepth:0,approvalRequired:true,issuedAt:new Date().toISOString(),expiresAt:new Date(Date.now()+60000).toISOString(),schema});
    const settingsRecord={settings,issuerHive:root,subjectHive:child};
    await assert.rejects(verifyMemoryPrincipalBinding({principal:"codex",hive:child,settingsRecord,trustedRoot,schema,humanAttested:false}),/attest/);
    const binding=await verifyMemoryPrincipalBinding({principal:"codex",hive:child,settingsRecord,trustedRoot,schema, humanAttested:true});
    assert.equal(binding.processIdentityAuthenticated,false);assert.equal(binding.roleAuthorityGranted,false);
});
