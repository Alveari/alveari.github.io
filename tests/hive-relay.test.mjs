import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, stat, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { charterFromPreset, composeCharter, evaluateGovernanceVotes, evaluatePolicyGate, authorizeNativeLegatusMove, DurableCoordinationJournal, MemoryCasStorage, legatusNativeMoves } from "../waggle/hive-relay/governance.mjs";
import { policyPackProfile } from "../waggle/hive-relay/policy-packs.mjs";
import { JsonFileCasStorage } from "../waggle/hive-relay/node-file-storage.mjs";

function pack({id,mandatory=true,constraint="synthetic-only",jurisdiction="demo-region",reviewAfter="2099-01-01T00:00:00Z",evidence="fixture.review"}={}){
    return {profile:policyPackProfile,version:1,id,category:"privacy",name:"Synthetic policy fixture",versionLabel:"fixture-v1",applicability:{jurisdictions:[jurisdiction],industries:[],organisationTypes:[]},effectiveFrom:"2020-01-01T00:00:00Z",effectiveUntil:null,reviewAfter,mandatory,sourceReferences:[{uri:`urn:synthetic:policy:${id}`,title:"Synthetic test fixture, not legal source",version:"fixture-v1"}],rules:[{id:"context.classification",constraint}],evidenceRequirements:[{id:evidence,description:"Synthetic evidence fixture"}]};
}

test("the Relay contract retains exactly the seven upstream Legatus native moves",()=>{
    assert.deepEqual(legatusNativeMoves,["delegate","handoff","approve","fail","retry","cancel","resume"]);
});

test("six constitutional presets compose restrictively without rewriting native Legatus transitions",()=>{
    const presets=["founder-led","corporate","cooperative","dao","public-institution","custom"];
    for(const preset of presets)assert.equal(charterFromPreset(preset).preset,preset);
    const base=charterFromPreset("cooperative","co-op");
    const modifier={profile:"alv-hive-relay-governance-modifier-v0.1",version:1,id:"privacy-review",quorum:.8,approvalThreshold:4,separationOfDuties:["privacy-reviewer"],escalation:["external-review"],recovery:"independent-review"};
    const effective=composeCharter(base,[modifier]);
    assert.equal(effective.quorum,.8);assert.equal(effective.approvalThreshold,4);assert.ok(effective.separationOfDuties.includes("privacy-reviewer"));
    const vote=evaluateGovernanceVotes({...base,modifiers:[modifier]},{eligible:["a","b","c","d","e"],votes:[{principal:"a",choice:"approve"},{principal:"b",choice:"approve"},{principal:"c",choice:"approve"},{principal:"d",choice:"approve"}]});
    assert.equal(vote.status,"approved");assert.equal(vote.nativeTransitionPerformed,false);
});

test("quorum and separation of duties fail closed on missing participation and self approval",()=>{
    const charter=charterFromPreset("corporate","corp");
    assert.equal(evaluateGovernanceVotes(charter,{eligible:["requester","a","b","c"],votes:[{principal:"a",choice:"approve"}]}).status,"pending");
    assert.throws(()=>evaluateGovernanceVotes(charter,{eligible:["requester","a"],votes:[{principal:"requester",choice:"approve"}],subjectRoleByPrincipal:{requester:"requester"}}),/Separation of duties/);
    assert.throws(()=>evaluateGovernanceVotes(charter,{eligible:["a"],votes:[{principal:"a",choice:"approve"},{principal:"a",choice:"approve"}]}),/Duplicate/);
});

test("policy packs report applicability, versions, evidence, review dates and mandatory conflict without compliance claims",()=>{
    const a=pack({id:"privacy-a",constraint:"synthetic-only"}),b=pack({id:"privacy-b",constraint:"public-only"});
    const conflict=evaluatePolicyGate([a,b],{context:{jurisdiction:"demo-region"},evidenceIds:["fixture.review"]});
    assert.equal(conflict.allowed,false);assert.equal(conflict.status,"conflict-fail-closed");assert.equal(conflict.legalComplianceClaim,false);
    const missing=evaluatePolicyGate([a],{context:{jurisdiction:"demo-region"},evidenceIds:[]});assert.equal(missing.allowed,false);assert.equal(missing.status,"evidence-required");
    const notApplicable=evaluatePolicyGate([a],{context:{jurisdiction:"elsewhere"},evidenceIds:["fixture.review"]});assert.equal(notApplicable.applicablePackIds.length,0);assert.equal(notApplicable.allowed,true);
    const reviewDue=evaluatePolicyGate([pack({id:"old",reviewAfter:"2020-01-01T00:00:00Z"})],{context:{jurisdiction:"demo-region"},evidenceIds:["fixture.review"],now:Date.parse("2026-12-28T00:00:00Z")});assert.equal(reviewDue.allowed,false);assert.equal(reviewDue.status,"mandatory-policy-review-due");
});

test("policy and voting results are separate, fail-closed inputs to the unchanged native move name",()=>{
    assert.equal(authorizeNativeLegatusMove({move:"handoff"}).nativeMove,"handoff");
    assert.throws(()=>authorizeNativeLegatusMove({move:"invented"}),/Unknown Legatus native move/);
});

test("journal is idempotent, replayable, hash chained and rejects stale writers and reused event IDs",async()=>{
    const storage=new MemoryCasStorage(),journal=new DurableCoordinationJournal(storage,{clock:()=>"2026-12-28T00:00:00Z"});
    const old=await journal.acquireWriter("writer-a");
    const handover={from:"agent-a",to:"agent-b",currentState:"synthetic state",nextActions:["inspect"],constraints:["offline"]};
    const input={eventId:"evt-1",thread:"thread-1",nativeMove:"handoff",payload:{case:"synthetic"},memoryHandover:handover,causalRef:{profile:"chronosphere-event-ref-v0.1",eventId:"chrono-demo-1"},evidenceRefs:["urn:sha256:"+"a".repeat(64)]};
    const first=await journal.append(input,old),same=await journal.append(input,old);assert.equal(first.duplicate,false);assert.equal(same.duplicate,true);
    await assert.rejects(journal.append({...input,payload:{case:"changed"}},old),/reused/);
    const next=await journal.acquireWriter("writer-b");await assert.rejects(journal.append({eventId:"evt-old",thread:"thread",nativeMove:"retry"},old),/Stale writer/);
    const result=await journal.append({eventId:"evt-2",thread:"thread-1",nativeMove:"resume",payload:{}},next);
    assert.equal(result.event.previousCommitment,first.event.commitment);assert.equal((await journal.recover()).events.length,2);
    const damaged=await storage.read();damaged.events[0].payload.case="tampered";storage.snapshot=damaged;await assert.rejects(journal.replay(),/integrity/);
});

test("mandatory policy and charter voting gates need separate verifier callbacks before journaling",async()=>{
    const charter=charterFromPreset("cooperative","strict",{policyPacks:["mandatory-pack"]}),journal=new DurableCoordinationJournal(new MemoryCasStorage(),{charter});
    const token=await journal.acquireWriter("synthetic-writer");
    await assert.rejects(journal.append({eventId:"a",thread:"t",nativeMove:"delegate"},token),/policy-pack result/);
    const gov={status:"approved",nativeTransitionPerformed:false,commitment:"urn:sha256:"+"b".repeat(64)};
    const policy={allowed:true,commitment:"urn:sha256:"+"c".repeat(64)};
    await assert.rejects(journal.append({eventId:"b",thread:"t",nativeMove:"delegate",governanceResult:gov,policyResult:policy},token),/failed verification/);
    const secured=new DurableCoordinationJournal(new MemoryCasStorage(),{charter,verifyGovernanceArtifact:x=>x===gov,verifyPolicyArtifact:x=>x===policy});
    const securedToken=await secured.acquireWriter("secured-writer");
    const saved=await secured.append({eventId:"c",thread:"t",nativeMove:"delegate",governanceResult:gov,policyResult:policy},securedToken);
    assert.equal(saved.event.nativeMove,"delegate");assert.equal((await secured.replay()).events.length,1);
});

test("file journal persists across reopen, preserves existing data and uses owner-only mode",async()=>{
    const dir=await mkdtemp(join(tmpdir(),"hive-relay-test-")),path=join(dir,"relay.json");
    try{
        const store=new JsonFileCasStorage(path);assert.equal((await store.initialize({profile:"alv-hive-relay-journal-v0.1",version:1,revision:0,writerEpoch:0,writerId:null,events:[]})).created,true);
        assert.equal((await store.initialize({bad:true})).created,false);
        const journal=new DurableCoordinationJournal(store),token=await journal.acquireWriter("local-test");
        await journal.append({eventId:"file-event-1",thread:"file-thread",nativeMove:"approve",payload:{synthetic:true}},token);
        const reopened=new DurableCoordinationJournal(new JsonFileCasStorage(path));assert.equal((await reopened.recover()).events.length,1);
        if(process.platform!=="win32")assert.equal((await stat(path)).mode&0o777,0o600);
    }finally{await rm(dir,{recursive:true,force:true});}
});

test("journal CAS fault after durable write recovers and retries idempotently",async()=>{
    const base=new MemoryCasStorage();let failOnce=false;
    const fault={read:()=>base.read(),compareAndSwap:async(...args)=>{const result=await base.compareAndSwap(...args);if(result&&failOnce){failOnce=false;throw new Error("synthetic response-loss fault");}return result;}};
    const journal=new DurableCoordinationJournal(fault),token=await journal.acquireWriter("fault-test");failOnce=true;
    const input={eventId:"replay-after-fault",thread:"fault-thread",nativeMove:"fail",payload:{synthetic:true}};
    await assert.rejects(journal.append(input,token),/response-loss/);
    assert.equal((await journal.recover()).events.length,1);
    assert.equal((await journal.append(input,token)).duplicate,true);
});

test("offline Relay CLI checkpoints and restores to a new verified destination",async()=>{
    const dir=await mkdtemp(join(tmpdir(),"hive-relay-cli-")),journalPath=join(dir,"source.json"),snapshot=join(dir,"checkpoint.json"),restored=join(dir,"restored.json"),cli=fileURLToPath(new URL("../bin/hive-relay.mjs",import.meta.url));
    const run=(...args)=>spawnSync(process.execPath,[cli,...args],{encoding:"utf8"});
    try{
        assert.equal(run("init","--file",journalPath).status,0);
        const writer=JSON.parse(run("writer","--file",journalPath,"--writer","cli-test").stdout);
        const appended=run("append","--file",journalPath,"--token",JSON.stringify(writer),"--event-id","cli-event-1","--thread","cli-thread","--move","handoff","--payload",JSON.stringify({synthetic:true}));
        assert.equal(appended.status,0);
        const checkpoint=run("checkpoint","--file",journalPath,"--to",snapshot);assert.equal(checkpoint.status,0);assert.equal(JSON.parse(checkpoint.stdout).valid,true);
        const recovery=run("restore","--file",journalPath,"--from",snapshot,"--to",restored);assert.equal(recovery.status,0);assert.equal(JSON.parse(recovery.stdout).records,1);
        assert.notEqual(run("restore","--file",journalPath,"--from",snapshot,"--to",restored).status,0);
        assert.equal(JSON.parse(await readFile(restored,"utf8")).events.length,1,"refused overwrite must preserve the existing destination");
    }finally{await rm(dir,{recursive:true,force:true});}
});
