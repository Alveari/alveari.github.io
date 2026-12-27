import { canonical, maxDepth } from "./profile.mjs";
export const organisationalBlueprintProfile="alv-organisational-blueprint-v0.1";
const enc=new TextEncoder(), signatureMethod="portal-p256-spki-sha256-v1", signatureFormat="ecdsa-p256-sha256-raw-rs-base64url";
const check=(ok,message)=>{if(!ok)throw new Error(message);};
const b64=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll("+","-").replaceAll("/","_").replace(/=+$/u,"");
const decode=value=>Uint8Array.from(atob(value.replaceAll("-","+").replaceAll("_","/")+"=".repeat((4-value.length%4)%4)),c=>c.charCodeAt(0));
async function commitment(value){const bytes=await crypto.subtle.digest("SHA-256",enc.encode(canonical(value)));return "urn:sha256:"+Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,"0")).join("");}
const signValue=async(key,value)=>b64(await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},key,enc.encode(canonical(["alvearium-genesis-portal-v1","organisational-blueprint-v0.1",value]))));
export function validateBlueprintDraft(draft){
    const allowed=new Set(["profile","version","kind","issuer","label","purpose","identityDepth","delegationDepth","approvalThreshold","branching","resourceCeiling","offspring","commitment","signature"]);
    check(draft&&Object.keys(draft).every(key=>allowed.has(key)),"Blueprint contains unknown or executable fields.");
    if(draft.issuer!==undefined)check(typeof draft.issuer==="string"&&/^urn:sha256:[0-9a-f]{64}$/u.test(draft.issuer),"Blueprint issuer must be a Gateway ID.");
    check(draft&&["root","queen-bee"].includes(draft.kind),"Blueprint kind must be root or queen-bee.");
    check(typeof draft.label==="string"&&draft.label.trim()&&draft.label.length<=120&&typeof draft.purpose==="string"&&draft.purpose.trim()&&draft.purpose.length<=240,"Blueprint label and purpose are required and bounded.");
    check(Number.isInteger(draft.identityDepth)&&draft.identityDepth>=1&&draft.identityDepth<=maxDepth,"Identity lineage depth exceeds the Genesis 32-generation boundary.");
    check(Number.isInteger(draft.delegationDepth)&&draft.delegationDepth>=0&&draft.delegationDepth<=8,"Delegation depth must be bounded from zero to eight.");
    check(Number.isInteger(draft.approvalThreshold)&&draft.approvalThreshold>=1&&draft.approvalThreshold<=100,"Approval threshold must be bounded.");
    check(Number.isInteger(draft.branching)&&draft.branching>=1&&draft.branching<=8&&Number.isSafeInteger(draft.resourceCeiling)&&draft.resourceCeiling>=0,"Branching and resource ceilings must be explicit and bounded.");
    check(Array.isArray(draft.offspring)&&draft.offspring.length<=8,"Blueprint offspring list is capped at eight entries.");
    const names=new Set(); for(const item of draft.offspring){check(item&&Object.keys(item).every(key=>["displayName","role","cooperatesWith","executionDependencies"].includes(key))&&typeof item.displayName==="string"&&item.displayName.trim()&&typeof item.role==="string"&&item.role.trim(),"Offspring require a name and specialist role; executable fields are forbidden.");const normalized=item.displayName.trim().toLowerCase();check(!names.has(normalized),"Blueprint offspring names must be unique.");names.add(normalized);for(const key of ["cooperatesWith","executionDependencies"])check(Array.isArray(item[key])&&new Set(item[key]).size===item[key].length&&item[key].every(x=>typeof x==="string"&&x.trim()),"Blueprint relationship lists must be unique string identifiers.");}
    if(draft.kind==="root")check(draft.offspring.length===0,"A root blueprint cannot include Queen Bee offspring.");
    return true;
}
export async function signOrganisationalBlueprint(signer,draft){
    check(signer?.key&&signer?.bundle?.chain?.at(-1)?.manifest?.id,"A Genesis signing Hive is required.");validateBlueprintDraft(draft);
    const claims={profile:organisationalBlueprintProfile,version:1,...structuredClone(draft),issuer:signer.bundle.chain.at(-1).manifest.id};
    const digest=await commitment(claims);return {...claims,commitment:digest,signature:{method:signatureMethod,format:signatureFormat,value:await signValue(signer.key,{...claims,commitment:digest})}};
}
export async function verifyOrganisationalBlueprint(value,signer){
    check(value?.profile===organisationalBlueprintProfile&&value.version===1&&signer?.bundle?.chain?.at(-1)?.manifest?.id===value.issuer,"Blueprint profile or issuer mismatch.");
    const {commitment:digestValue,signature,...draft}=value;validateBlueprintDraft(draft);
    const claims={...draft};check(await commitment(claims)===digestValue,"Blueprint commitment mismatch.");
    check(signature?.method===signatureMethod&&signature.format===signatureFormat,"Unsupported blueprint signature format.");
    const record=signer.bundle.chain.at(-1), encoded=record.publicKey;const pub=await crypto.subtle.importKey("spki",decode(encoded),{name:"ECDSA",namedCurve:"P-256"},false,["verify"]);
    check(await crypto.subtle.verify({name:"ECDSA",hash:"SHA-256"},pub,decode(signature.value),enc.encode(canonical(["alvearium-genesis-portal-v1","organisational-blueprint-v0.1",{...claims,commitment:digestValue}]))),"Blueprint signature is invalid.");
    return {valid:true,commitment:digestValue,kind:value.kind,issuer:value.issuer};
}
export function inspectBlueprint(blueprint){check(blueprint?.profile===organisationalBlueprintProfile,"Unsupported blueprint.");validateBlueprintDraft(blueprint);return {kind:blueprint.kind,label:blueprint.label,purpose:blueprint.purpose,offspring:blueprint.offspring.map(x=>({...x})),limits:{identityDepth:blueprint.identityDepth,delegationDepth:blueprint.delegationDepth,approvalThreshold:blueprint.approvalThreshold,branching:blueprint.branching,resourceCeiling:blueprint.resourceCeiling},executable:false};}
