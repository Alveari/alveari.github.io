export type GatewayId = `urn:sha256:${string}`;
export type ContextClass = "public" | "synthetic-private" | "secret";
export type DecisionStatus = "allow" | "deny";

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
