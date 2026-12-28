export type GatewayId = `urn:sha256:${string}`;
export type ContextClass = "public" | "synthetic-private" | "secret";
export type DecisionStatus = "allow" | "deny";

export const maxDepth: 32;
export const maxFileBytes: number;
export function canonical(value: unknown): string;
export function parseFile(source: string): unknown;
export function validateManifest(manifest: unknown, schema: unknown): void;
export interface GenesisRecord {
    manifest: Record<string, unknown>;
    digest: string;
    publicKey: string;
    signature: string;
    parentSignature?: string;
}
export interface GenesisPackage {
    profile: "alvearium-genesis-portal-v1";
    chain: GenesisRecord[];
}
export interface GenesisGateway { bundle: GenesisPackage; key: CryptoKey; }
export function createGateway(name: string, schema: unknown, parent?: GenesisGateway): Promise<GenesisGateway>;
export function verifyBundle(bundle: GenesisPackage, schema: unknown): Promise<{ record: GenesisRecord; publicKey: CryptoKey }>;
export function exportKey(gateway: GenesisGateway): Promise<{ profile: string; gateway: GatewayId; privateKey: string }>;
export function restoreKey(bundle: GenesisPackage, backup: { profile: string; gateway: GatewayId; privateKey: string }, schema: unknown): Promise<GenesisGateway>;
export function issueGrant(parent: GenesisGateway, childId: GatewayId, now?: number): Promise<{ claims: { subject: GatewayId; resource: GatewayId; action: string; issued: number; expires: number }; signature: string }>;
export function readStatus(grant: { claims: Record<string, unknown>; signature: string }, parent: GenesisPackage, child: GenesisPackage, schema: unknown, now?: number): Promise<string>;

export interface ProposedContext {
    commitment: GatewayId;
    classification: ContextClass;
    byteLength: number;
}

export interface ProposedAction {
    profile: "alv-proposed-action-v0.1";
    id: string;
    actorGateway: GatewayId;
    action: string;
    resource: string;
    purpose: string;
    audience: string;
    contexts: ProposedContext[];
}

export interface DecisionReceipt {
    profile: "alv-authority-decision-receipt-v0.1";
    commitment: GatewayId;
    claims: Record<string, unknown>;
    signature: { method: "portal-p256-spki-sha256-v1"; format: "ecdsa-p256-sha256-raw-rs-base64url"; value: string };
}

export interface AuthorityRecord {
    settings: Record<string, unknown>;
    issuerHive: { bundle: unknown; key?: CryptoKey };
    subjectHive: { bundle: unknown; key?: CryptoKey };
    resolveParent?: (commitment: GatewayId) => AuthorityRecord | null;
}

export interface EvaluationResult {
    decision: DecisionStatus;
    reason: string;
    receipt: DecisionReceipt;
}

export class AuthorityEvaluationEngine {
    constructor(options: {
        schema: unknown;
        trustedRoot: Record<string, unknown>;
        rootHive: { bundle: unknown; key: CryptoKey };
        verifyApproval?: (approval: unknown, proposal: ProposedAction, claims: Record<string, unknown>) => boolean | Promise<boolean>;
        verifyContext?: (context: ProposedContext) => boolean | Promise<boolean>;
        now?: () => number;
    });
    evaluate(proposal: ProposedAction, authority: AuthorityRecord, options?: { approval?: unknown }): Promise<EvaluationResult>;
    revoke(commitment: GatewayId): void;
    usageFor(commitment: GatewayId): Readonly<{ invocations: number; contextBytes: number; receiptRecords: number }>;
}

export function verifyDecisionReceipt(
    receipt: DecisionReceipt,
    rootHive: { bundle: unknown },
    trustedRoot: Record<string, unknown>,
    schema: unknown
): Promise<{ valid: true; decision: DecisionStatus; reason: string }>;

export function exportSettingsAsPcpGrant(settings: unknown, adapters: Record<string, (...args: any[]) => unknown>): Promise<Record<string, unknown>>;
export function importPcpGrantAsSettingsProposal(grant: unknown, adapters: Record<string, (...args: any[]) => unknown>): Promise<Record<string, unknown>>;
export function exportProposalAsContextRequest(proposal: ProposedAction, adapters: Record<string, (...args: any[]) => unknown>): Promise<Record<string, unknown>>;
export function importContextBundleAsDisclosure(bundle: unknown, adapters: Record<string, (...args: any[]) => unknown>): Promise<Record<string, unknown>>;
export function exportCoordinationIntent(intent: Record<string, unknown>, adapters: Record<string, (...args: any[]) => unknown>): Promise<Record<string, unknown>>;
export function importLegatusEnvelope(envelope: unknown, adapters: Record<string, (...args: any[]) => unknown>): Promise<Record<string, unknown>>;

export type GenesisFoundingPathway = "independent" | "descendant" | "genome-template" | "adopted" | "collectively-founded";
export interface OriginAttestor { bundle: unknown; key: CryptoKey; }
export interface OriginStatement {
    profile: "alv-genesis-origin-v0.1-experimental";
    version: 1;
    gateway: GatewayId;
    pathway: GenesisFoundingPathway;
    declaredAt: string;
    cryptographicParents: Array<{ gateway: GatewayId; manifestCommitment: GatewayId }>;
    organisationalAffiliations: Array<{ organisation: string; relationship: string }>;
    genomeTemplateCommitment: GatewayId | null;
    adoptionEvidence: { adopterGateway: GatewayId; evidenceCommitment: GatewayId } | null;
    collectiveFounders: GatewayId[];
    consentThreshold: number;
    provenance: Array<Record<string, unknown>>;
    commitment: GatewayId;
    signatures: Array<{ signerGateway: GatewayId; method: string; format: string; value: string }>;
}
export function createOriginStatement(input: {
    gatewayBundle: unknown; pathway: GenesisFoundingPathway; signers: OriginAttestor[]; schema: unknown;
    organisationalAffiliations?: OriginStatement["organisationalAffiliations"];
    genomeTemplateCommitment?: GatewayId | null;
    adoptionEvidence?: OriginStatement["adoptionEvidence"];
    collectiveFounders?: GatewayId[]; consentThreshold?: number; provenance?: OriginStatement["provenance"];
    declaredAt?: string;
}): Promise<{ statement: OriginStatement; status: "experimental"; authorityGranted: false }>;
export function verifyOriginStatement(statement: OriginStatement, gatewayBundle: unknown, attestorBundles: Array<{ bundle: unknown }>, schema: unknown): Promise<Record<string, unknown>>;

export interface GenomePolicy {
    id: string;
    scope: "governance" | "authority-ceiling" | "memory" | "cooperation" | "organisational";
    constraints: Record<string, unknown>;
    consent: { mode: "founder" | "unanimous" | "quorum" | "designated-stewards"; threshold: number; eligiblePrincipals: GatewayId[] };
    provenance: { source: string; version: string; effectiveAt: string; evidenceCommitments?: GatewayId[] };
}
export interface GenomeDocument {
    profile: "alv-genome-v0.1";
    version: 1;
    genomeId: string;
    revision: number;
    parentCommitments: GatewayId[];
    createdAt: string;
    policies: GenomePolicy[];
    extensions: Record<string, { critical: boolean; value: unknown }>;
    amendment: Record<string, unknown> | null;
    commitment: GatewayId;
    signatures: Array<{ signerGateway: GatewayId; method: string; format: string; value: string }>;
}
export function createGenome(input: { genomeId: string; revision?: number; parentCommitments?: GatewayId[]; policies: GenomePolicy[]; extensions?: GenomeDocument["extensions"]; amendment?: GenomeDocument["amendment"]; signers: OriginAttestor[]; schema: unknown; knownExtensions?: Set<string>; createdAt?: string }): Promise<GenomeDocument>;
export function verifyGenome(genome: GenomeDocument, signerBundles: Array<{ bundle: unknown }>, schema: unknown, options?: { knownExtensions?: Set<string>; consentBundles?: Array<{ bundle: unknown }> }): Promise<Record<string, unknown>>;
export function proposeGenomeAmendment(genome: GenomeDocument, policies: GenomePolicy[], options: { eligiblePrincipals: GatewayId[]; consentThreshold: number; proposedAt?: string }): Promise<Record<string, unknown>>;
export function signGenomeConsent(proposal: Record<string, unknown>, signer: OriginAttestor, schema: unknown): Promise<{ principal: GatewayId; signature: Record<string, string> }>;
export function applyGenomeAmendment(input: { genome: GenomeDocument; priorSignerBundles: Array<{ bundle: unknown }>; priorConsentBundles?: Array<{ bundle: unknown }>; proposal: Record<string, unknown>; consents: Array<Record<string, unknown>>; consentBundles: Array<{ bundle: unknown }>; signers: OriginAttestor[]; schema: unknown }): Promise<GenomeDocument>;
export function verifyGenomeInheritance(genomes: GenomeDocument[], signerBundles: Array<{ bundle: unknown }>, schema: unknown, options?: { consentBundles?: Array<{ bundle: unknown }>; knownExtensions?: Set<string> }): Promise<GenomeDocument[]>;
export function evaluateGenomeAuthority(genomes: GenomeDocument[], request: { action: string; resource: string; delegationDepth: number; approvalRequired: boolean }): { allowed: true; genomes: GatewayId[] };
export const governancePresetNames: readonly string[];
export function governanceModifier(preset: string, options?: Record<string, unknown>): { profile: string; preset: string; policies: GenomePolicy[]; certification: false };
export function composeAuthorityModifiers(modifiers: Array<{ policies: GenomePolicy[] }>): Record<string, unknown>;

export const capabilityLibraryProfile: "alv-capability-library-v0.1";
export const capabilityLibrary: readonly Readonly<{ id: string; resource: string; action: string; tags: readonly string[] }>[];
export function searchCapabilities(query: string, extensions?: Array<{ id: string; resource: string; action: string; tags?: string[] }>): Array<{ id: string; resource: string; action: string; tags: string[] }>;
export function appendCapability(scopeText: string, identifier: string): string;
export function inspectFamilyWindow(options: { generations: number; branching: number; offset?: number; limit?: number; root?: string; existingDepth?: number }): { profile: string; total: number; offset: number; limit: number; more: boolean; nodes: Array<Record<string, unknown>> };
export function validateFamilyBoundary(options: { identityDepth: number; delegationDepth: number; approvalThreshold: number; branching: number; resourceCeiling: number; currentDepth?: number }): true;
export type AuthorityLifetime = { mode: "fixed" | "until-revoked"; issuedAt: string; expiresAt: string | null };
export function lifetimeFromPreset(preset: "15m" | "1h" | "24h" | "7d" | "30d" | "until-revoked", issuedAt?: string): AuthorityLifetime;
export function issueAuthorityLimits(options: Record<string, unknown>): Promise<Record<string, unknown>>;
export function verifyAuthorityLimits(profile: Record<string, unknown>, issuer: { bundle: unknown }, options: { schema: unknown; trustedRoot: Record<string, unknown>; now?: number; revoked?: Set<string> }): Promise<{ valid: true; commitment: string; expiresAt: string | null; untilRevoked: boolean }>;
export function syntheticMemoryRecords(): Array<Record<string, unknown>>;
export function retrieveMemory(records: Array<Record<string, unknown>>, options?: Record<string, unknown>): Record<string, unknown>;
export function appendSyntheticMemoryRecord(records: Array<Record<string, unknown>>, options: Record<string, unknown>): Promise<Record<string, unknown>>;
export function exportMemoryCollection(records: Array<Record<string, unknown>>, options?: Record<string, unknown>): Promise<Record<string, unknown>>;
export function verifyMemoryCollection(bundle: Record<string, unknown>): Promise<{ valid: true; records: number; commitment: string }>;
export function verifyMemoryPrincipalBinding(options: Record<string, unknown>): Promise<{ profile: string; principal: string; gateway: string; genesisManifestCommitment: string; authorityCommitment: string; processIdentityAuthenticated: false; roleAuthorityGranted: false }>;
export function signOrganisationalBlueprint(signer: { key: CryptoKey; bundle: unknown }, draft: Record<string, unknown>): Promise<Record<string, unknown>>;
export function verifyOrganisationalBlueprint(blueprint: Record<string, unknown>, signer: { bundle: unknown }): Promise<{ valid: true; commitment: string; kind: string; issuer: string }>;
export function inspectBlueprint(blueprint: Record<string, unknown>): Record<string, unknown>;
