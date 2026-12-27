import { legatusNativeMoves } from "../../genesis/interop/legatus-adapter.mjs";

export const charterProfile="alv-hive-relay-charter-v0.1";
export const modifierProfile="alv-hive-relay-governance-modifier-v0.1";
export const nativeMoves=legatusNativeMoves;
const check=(ok,message)=>{if(!ok)throw new Error(message);};
export const constitutionalPresets=Object.freeze({
    "founder-led":{label:"Founder-led",quorum:1,approvalThreshold:1,separationOfDuties:[],escalation:["founder"],recovery:"founder-review"},
    corporate:{label:"Corporate",quorum:.5,approvalThreshold:2,separationOfDuties:["requester","approver"],escalation:["team-lead","executive"],recovery:"two-person-review"},
    cooperative:{label:"Cooperative",quorum:.5,approvalThreshold:2,separationOfDuties:["requester","approver"],escalation:["member-council"],recovery:"member-council"},
    dao:{label:"DAO",quorum:.5,approvalThreshold:3,separationOfDuties:["proposer","voter","executor"],escalation:["governance-forum"],recovery:"delayed-member-vote"},
    "public-institution":{label:"Public institution",quorum:.66,approvalThreshold:2,separationOfDuties:["requester","approver","auditor"],escalation:["oversight-body"],recovery:"documented-oversight"},
    custom:{label:"Custom constitution",quorum:.5,approvalThreshold:1,separationOfDuties:[],escalation:[],recovery:"manual-review"}
});

export function charterFromPreset(preset,id="charter-draft",overrides={}){
    const base=constitutionalPresets[preset];check(base,"Unknown constitutional preset.");
    const charter={profile:charterProfile,version:1,id,preset,...structuredClone(base),...overrides,modifiers:overrides.modifiers??[],policyPacks:overrides.policyPacks??[]};
    validateCharter(charter);return charter;
}

export function validateModifier(modifier){
    const keys=["profile","version","id","quorum","approvalThreshold","separationOfDuties","escalation","recovery"];
    check(modifier&&Object.keys(modifier).length===keys.length&&keys.every(key=>Object.hasOwn(modifier,key)),"Modifier has missing or unknown fields.");
    check(modifier?.profile===modifierProfile&&modifier.version===1,"Unsupported governance modifier profile.");
    check(typeof modifier.id==="string"&&/^[a-z0-9][a-z0-9._-]{0,79}$/.test(modifier.id),"Modifier ID is invalid.");
    check(Number.isFinite(modifier.quorum)&&modifier.quorum>=0&&modifier.quorum<=1,"Modifier quorum must be a ratio from zero to one.");
    check(Number.isInteger(modifier.approvalThreshold)&&modifier.approvalThreshold>=1&&modifier.approvalThreshold<=100,"Modifier threshold is invalid.");
    check(Array.isArray(modifier.separationOfDuties)&&Array.isArray(modifier.escalation)&&typeof modifier.recovery==="string"&&modifier.recovery.trim(),"Modifier separation, escalation and recovery must be explicit.");
    return true;
}

export function validateCharter(charter){
    const keys=["profile","version","id","preset","label","quorum","approvalThreshold","separationOfDuties","escalation","recovery","modifiers","policyPacks"];
    check(charter&&Object.keys(charter).length===keys.length&&keys.every(key=>Object.hasOwn(charter,key)),"Charter fields are incomplete or contain unknown values.");
    check(charter.profile===charterProfile&&charter.version===1&&typeof charter.id==="string"&&charter.id.length<=80,"Unsupported organisational charter.");
    check(Object.hasOwn(constitutionalPresets,charter.preset)&&typeof charter.label==="string"&&charter.label.trim(),"Charter preset or label is invalid.");
    check(Number.isFinite(charter.quorum)&&charter.quorum>=0&&charter.quorum<=1&&Number.isInteger(charter.approvalThreshold)&&charter.approvalThreshold>=1&&charter.approvalThreshold<=100,"Charter quorum or approval threshold is invalid.");
    for(const key of ["separationOfDuties","escalation","modifiers","policyPacks"])check(Array.isArray(charter[key]),`Charter ${key} must be an array.`);
    check(new Set(charter.separationOfDuties).size===charter.separationOfDuties.length&&charter.separationOfDuties.every(x=>typeof x==="string"&&x.trim()),"Separation-of-duties roles must be unique nonempty labels.");
    check(new Set(charter.policyPacks).size===charter.policyPacks.length&&charter.policyPacks.every(x=>typeof x==="string"&&/^[a-z0-9][a-z0-9._-]{0,79}$/.test(x)),"Policy-pack references must be unique stable IDs.");
    charter.modifiers.forEach(validateModifier);check(new Set(charter.modifiers.map(x=>x.id)).size===charter.modifiers.length,"Governance modifier IDs must be unique.");
    return true;
}

export function composeCharter(charter,modifiers=charter.modifiers){
    validateCharter({...charter,modifiers});
    const all=[...modifiers];all.forEach(validateModifier);
    return {profile:"alv-hive-relay-effective-charter-v0.1",version:1,id:charter.id,preset:charter.preset,label:charter.label,
        quorum:Math.max(charter.quorum,...all.map(x=>x.quorum)),
        approvalThreshold:Math.max(charter.approvalThreshold,...all.map(x=>x.approvalThreshold)),
        separationOfDuties:[...new Set([...charter.separationOfDuties,...all.flatMap(x=>x.separationOfDuties)])].sort(),
        escalation:[...new Set([...charter.escalation,...all.flatMap(x=>x.escalation)])],
        recovery:[charter.recovery,...all.map(x=>x.recovery)],modifierIds:all.map(x=>x.id),policyPacks:[...charter.policyPacks]};
}

export function evaluateGovernanceVotes(charter,{eligible=[],votes=[],subjectRoleByPrincipal={}}={}){
    validateCharter(charter);const effective=composeCharter(charter),uniqueEligible=new Set(eligible),uniqueVotes=new Map();
    for(const vote of votes){check(uniqueEligible.has(vote.principal),"Vote is from an ineligible member.");check(!uniqueVotes.has(vote.principal),"Duplicate member vote.");check(["approve","deny","abstain"].includes(vote.choice),"Unknown governance vote.");
        const role=subjectRoleByPrincipal[vote.principal];if(effective.separationOfDuties.includes(role)&&vote.choice==="approve")throw new Error("Separation of duties forbids this principal from approving its own proposal.");uniqueVotes.set(vote.principal,vote.choice);}
    const quorumMet=uniqueEligible.size>0&&uniqueVotes.size/uniqueEligible.size>=effective.quorum;
    const approvals=[...uniqueVotes.values()].filter(x=>x==="approve").length,denials=[...uniqueVotes.values()].filter(x=>x==="deny").length;
    const approved=quorumMet&&denials===0&&approvals>=effective.approvalThreshold;
    return {profile:"alv-hive-relay-vote-result-v0.1",status:approved?"approved":denials?"denied":"pending",quorumMet,approvals,denials,threshold:effective.approvalThreshold,quorum:effective.quorum,nativeTransitionPerformed:false};
}
