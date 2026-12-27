import { createHash } from "node:crypto";
import { legatusNativeMoves } from "../../genesis/interop/legatus-adapter.mjs";
import { validateCharter, composeCharter, evaluateGovernanceVotes, charterFromPreset } from "./charters.mjs";
import { validatePolicyPack, reconcilePolicyPacks } from "./policy-packs.mjs";
import { authorizeNativeLegatusMove } from "./native-boundary.mjs";

export { validateCharter, composeCharter, evaluateGovernanceVotes, charterFromPreset, validatePolicyPack, reconcilePolicyPacks, legatusNativeMoves };
export { authorizeNativeLegatusMove };
export const relayJournalProfile="alv-hive-relay-journal-v0.1";
const check=(ok,message)=>{if(!ok)throw new Error(message);};
const stable=value=>{if(Array.isArray(value))return `[${value.map(stable).join(",")}]`;if(value&&typeof value==="object")return `{${Object.keys(value).sort().map(k=>`${JSON.stringify(k)}:${stable(value[k])}`).join(",")}}`;return JSON.stringify(value);};
const hash=value=>"urn:sha256:"+createHash("sha256").update(stable(value)).digest("hex");
const empty=()=>({profile:relayJournalProfile,version:1,revision:0,writerEpoch:0,writerId:null,events:[]});

export function evaluatePolicyGate(packs,options={}){
    const result=reconcilePolicyPacks(packs,options);
    const gate=["conflict-fail-closed","required-policy-missing","mandatory-policy-review-due"].includes(result.status)?{...result,allowed:false,reason:"Mandatory policy inputs conflict, are missing, or require review."}
        :result.status==="evidence-required"?{...result,allowed:false,reason:"Required evidence references are absent."}
            :{...result,allowed:true,reason:"Policy inputs reconciled; no legal compliance conclusion is made."};
    return {...gate,commitment:hash(gate)};
}

export class MemoryCasStorage{
    constructor(snapshot=empty()){this.snapshot=structuredClone(snapshot);}
    async read(){return structuredClone(this.snapshot);}
    async compareAndSwap(expectedRevision,next){if(this.snapshot.revision!==expectedRevision)return false;this.snapshot=structuredClone(next);return true;}
}

export class DurableCoordinationJournal{
    constructor(storage,{clock=()=>new Date().toISOString(),charter=null,verifyGovernanceArtifact=()=>false,verifyPolicyArtifact=()=>false}={}){this.storage=storage;this.clock=clock;this.charter=charter;this.verifyGovernanceArtifact=verifyGovernanceArtifact;this.verifyPolicyArtifact=verifyPolicyArtifact;if(charter)validateCharter(charter);}
    async acquireWriter(writerId){check(typeof writerId==="string"&&writerId.trim(),"Writer identity is required.");for(let attempt=0;attempt<8;attempt++){const current=await this.storage.read();const next={...current,revision:current.revision+1,writerEpoch:current.writerEpoch+1,writerId};if(await this.storage.compareAndSwap(current.revision,next))return {writerId,epoch:next.writerEpoch};}throw new Error("Could not acquire a new writer fence after concurrent updates.");}
    async append({eventId,thread,nativeMove,payload={},evidenceRefs=[],memoryHandover=null,causalRef=null,governanceResult=null,policyResult=null},token){
        check(token&&typeof token.writerId==="string"&&Number.isInteger(token.epoch),"A current writer fencing token is required.");check(legatusNativeMoves.includes(nativeMove),"Only the seven native Legatus moves may be recorded.");
        check(typeof eventId==="string"&&eventId.trim()&&typeof thread==="string"&&thread.trim(),"Idempotency event ID and coordination thread are required.");
        check(Array.isArray(evidenceRefs)&&evidenceRefs.every(x=>typeof x==="string"&&x.length<=512),"Evidence references must be bounded strings.");
        if(causalRef!==null)check(causalRef&&causalRef.profile==="chronosphere-event-ref-v0.1"&&typeof causalRef.eventId==="string"&&causalRef.eventId.trim()&&Object.keys(causalRef).every(key=>["profile","eventId","parentEventId","commitment"].includes(key)),"Causal references must use the opaque Chronosphere event-reference profile.");
        for(const ref of [governanceResult?.commitment,policyResult?.commitment])if(ref!==undefined&&ref!==null)check(/^urn:sha256:[0-9a-f]{64}$/.test(ref),"Governance and policy evidence references must be SHA-256 commitments.");
        if(memoryHandover!==null)check(memoryHandover&&typeof memoryHandover.from==="string"&&typeof memoryHandover.to==="string"&&typeof memoryHandover.currentState==="string"&&Array.isArray(memoryHandover.nextActions)&&Array.isArray(memoryHandover.constraints),"Memory handover needs structured current state and next actions.");
        const gate=authorizeNativeLegatusMove({move:nativeMove,governanceResult,policyResult,
            requiresGovernance:Boolean(this.charter&&this.charter.approvalThreshold>1),requiresPolicy:Boolean(this.charter&&this.charter.policyPacks.length),
            verifyGovernanceArtifact:this.verifyGovernanceArtifact,verifyPolicyArtifact:this.verifyPolicyArtifact});check(gate.allowed,gate.reason);
        for(let attempt=0;attempt<8;attempt++){
            const current=await this.storage.read();check(current.profile===relayJournalProfile&&current.version===1,"Unsupported Relay journal profile.");
            check(current.writerId===token.writerId&&current.writerEpoch===token.epoch,"Stale writer fence; acquire a new coordination writer token.");
            const previous=current.events.find(event=>event.eventId===eventId);if(previous){const same=previous.thread===thread&&previous.nativeMove===nativeMove&&stable(previous.payload)===stable(payload)
                &&stable(previous.evidenceRefs)===stable(evidenceRefs)&&stable(previous.memoryHandover)===stable(memoryHandover)&&stable(previous.causalRef)===stable(causalRef)
                &&previous.governanceResultRef===(governanceResult?.commitment??null)&&previous.policyResultRef===(policyResult?.commitment??null);
                check(same,"Idempotency key was reused with different event content.");return {event:previous,duplicate:true};}
            const body={profile:relayJournalProfile,version:1,sequence:current.events.length+1,eventId,thread,nativeMove,payload,evidenceRefs,memoryHandover,causalRef,
                governanceResultRef:governanceResult?.commitment??null,policyResultRef:policyResult?.commitment??null,writerId:token.writerId,writerEpoch:token.epoch,createdAt:this.clock(),previousCommitment:current.events.at(-1)?.commitment??null};
            const event={...body,commitment:hash(body)},next={...current,revision:current.revision+1,events:[...current.events,event]};
            if(await this.storage.compareAndSwap(current.revision,next))return {event,duplicate:false};
        }
        throw new Error("Journal append could not commit after concurrent writer changes.");
    }
    async replay(){const current=await this.storage.read();check(current.profile===relayJournalProfile&&current.version===1,"Unsupported Relay journal profile.");let previous=null;const eventIds=new Set();
        for(let index=0;index<current.events.length;index++){const event=current.events[index],{commitment,...body}=event;check(event.sequence===index+1&&event.previousCommitment===previous,"Journal sequence or causal hash chain mismatch.");check(!eventIds.has(event.eventId),"Journal replay found a duplicate event ID.");check(legatusNativeMoves.includes(event.nativeMove),"Journal contains an unknown Legatus move.");check(hash(body)===commitment,"Journal event integrity commitment mismatch.");eventIds.add(event.eventId);previous=commitment;}
        return {profile:relayJournalProfile,revision:current.revision,writerEpoch:current.writerEpoch,writerId:current.writerId,events:current.events,headCommitment:previous,valid:true};}
    async recover(){const result=await this.replay();return {...result,recovered:true};}
}
