import { legatusNativeMoves } from "../../genesis/interop/legatus-adapter.mjs";
const check=(ok,message)=>{if(!ok)throw new Error(message);};
export function authorizeNativeLegatusMove({move,governanceResult,policyResult,verifyGovernanceArtifact,verifyPolicyArtifact,requiresGovernance=false,requiresPolicy=false}){
    check(legatusNativeMoves.includes(move),"Unknown Legatus native move.");
    if(requiresPolicy&&!policyResult)return {allowed:false,nativeMove:move,reason:"The charter requires a separately evaluated policy-pack result.",nativeTransitionPerformed:false};
    if(policyResult&&(policyResult.allowed!==true||typeof verifyPolicyArtifact!=="function"||!verifyPolicyArtifact(policyResult)))return {allowed:false,nativeMove:move,reason:"Mandatory policy gate denied, lacks evidence, or failed verification.",nativeTransitionPerformed:false};
    if(requiresGovernance&&!governanceResult)return {allowed:false,nativeMove:move,reason:"The charter requires a separate verified governance result.",nativeTransitionPerformed:false};
    if(governanceResult){
        if(governanceResult.status!=="approved"||governanceResult.nativeTransitionPerformed!==false)return {allowed:false,nativeMove:move,reason:"A separately verified governance result is required.",nativeTransitionPerformed:false};
        if(!/^urn:sha256:[0-9a-f]{64}$/.test(governanceResult.commitment??""))return {allowed:false,nativeMove:move,reason:"Governance artifact needs an integrity commitment.",nativeTransitionPerformed:false};
        if(typeof verifyGovernanceArtifact!=="function"||!verifyGovernanceArtifact(governanceResult))return {allowed:false,nativeMove:move,reason:"Governance artifact verification failed.",nativeTransitionPerformed:false};
    }
    if(policyResult&&!/^urn:sha256:[0-9a-f]{64}$/.test(policyResult.commitment??""))return {allowed:false,nativeMove:move,reason:"Policy evidence needs an integrity commitment.",nativeTransitionPerformed:false};
    return {allowed:true,nativeMove:move,governanceResultRef:governanceResult?.commitment??null,nativeTransitionPerformed:false};
}
