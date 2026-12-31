export const policyPackProfile="alv-hive-relay-policy-pack-v0.1";
const check=(ok,message)=>{if(!ok)throw new Error(message);};
export const policyCategories=Object.freeze(["jurisdiction","industry","organisation","privacy","compliance"]);

export function validatePolicyPack(pack){
    const expected=["profile","version","id","category","name","versionLabel","applicability","effectiveFrom","effectiveUntil","reviewAfter","mandatory","sourceReferences","rules","evidenceRequirements"];
    check(pack&&Object.keys(pack).length===expected.length&&expected.every(key=>Object.hasOwn(pack,key)),"Policy pack has missing or unknown fields.");
    check(pack?.profile===policyPackProfile&&pack.version===1,"Unsupported policy-pack profile.");
    check(typeof pack.id==="string"&&/^[a-z0-9][a-z0-9._-]{0,79}$/.test(pack.id)&&policyCategories.includes(pack.category),"Policy pack identity or category is invalid.");
    check(typeof pack.name==="string"&&pack.name.trim()&&typeof pack.versionLabel==="string"&&pack.versionLabel.trim(),"Policy pack name and source version are required.");
    check(pack.applicability&&Object.keys(pack.applicability).length===3&&["jurisdictions","industries","organisationTypes"].every(key=>Array.isArray(pack.applicability[key])&&pack.applicability[key].every(x=>typeof x==="string")),"Policy applicability must explicitly declare its dimensions.");
    for(const key of ["effectiveFrom","reviewAfter"])check(Number.isFinite(Date.parse(pack[key])),`${key} must be a date.`);
    check(pack.effectiveUntil===null||Number.isFinite(Date.parse(pack.effectiveUntil)),"effectiveUntil must be a date or null.");
    check(Array.isArray(pack.sourceReferences)&&pack.sourceReferences.length>0&&pack.sourceReferences.every(x=>x&&Object.keys(x).length===3&&typeof x.uri==="string"&&typeof x.title==="string"&&typeof x.version==="string"),"Policy pack needs source URI, title and source version references.");
    check(typeof pack.mandatory==="boolean"&&Array.isArray(pack.rules)&&Array.isArray(pack.evidenceRequirements),"Policy mandatory flag, rules and evidence requirements are required.");
    for(const rule of pack.rules)check(rule&&Object.keys(rule).length===2&&typeof rule.id==="string"&&rule.id&&typeof rule.constraint==="string"&&rule.constraint,"Policy rule requires an identifier and explicit constraint label.");
    for(const evidence of pack.evidenceRequirements)check(evidence&&Object.keys(evidence).length===2&&typeof evidence.id==="string"&&evidence.id&&typeof evidence.description==="string"&&evidence.description,"Evidence requirements need stable identifiers and descriptions.");
    return true;
}

function applies(pack,context,now){
    if(now<Date.parse(pack.effectiveFrom)||(pack.effectiveUntil&&now>=Date.parse(pack.effectiveUntil)))return false;
    const dimensions=[[pack.applicability.jurisdictions,context.jurisdiction],[pack.applicability.industries,context.industry],[pack.applicability.organisationTypes,context.organisationType]];
    return dimensions.every(([accepted,value])=>accepted.length===0||accepted.includes(value));
}

export function reconcilePolicyPacks(packs,{context={},evidenceIds=[],requiredPackIds=[],now=Date.now()}={}){
    packs.forEach(validatePolicyPack);
    const applicable=packs.filter(pack=>applies(pack,context,now)),rules=new Map(),conflicts=[],missingEvidence=[],reviewDuePackIds=[];
    for(const pack of applicable){
        if(now>=Date.parse(pack.reviewAfter))reviewDuePackIds.push(pack.id);
        for(const rule of pack.rules){const current=rules.get(rule.id);if(current&&current.constraint!==rule.constraint&&(current.mandatory||pack.mandatory))conflicts.push({ruleId:rule.id,packIds:[current.packId,pack.id],constraints:[current.constraint,rule.constraint],mandatory:true});else if(!current)rules.set(rule.id,{packId:pack.id,constraint:rule.constraint,mandatory:pack.mandatory});}
        for(const requirement of pack.evidenceRequirements)if(!evidenceIds.includes(requirement.id))missingEvidence.push({packId:pack.id,...requirement});
    }
    const mandatoryConflict=conflicts.some(item=>item.mandatory),mandatoryReview=applicable.some(pack=>pack.mandatory&&reviewDuePackIds.includes(pack.id));
    const missingPackIds=requiredPackIds.filter(id=>!packs.some(pack=>pack.id===id));
    return {profile:"alv-hive-relay-policy-result-v0.1",applicablePackIds:applicable.map(x=>x.id),excludedPackIds:packs.filter(x=>!applicable.includes(x)).map(x=>x.id),missingPackIds,conflicts,missingEvidence,reviewDuePackIds,status:mandatoryConflict?"conflict-fail-closed":missingPackIds.length?"required-policy-missing":missingEvidence.length?"evidence-required":mandatoryReview?"mandatory-policy-review-due":"policy-inputs-reconciled",legalComplianceClaim:false,policyDecisionIsLegatusMove:false};
}
