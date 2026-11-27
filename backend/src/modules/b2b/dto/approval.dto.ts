// DTOs B2B — sans class-validator (validation manuelle dans le service)
// Les interfaces TypeScript suffisent pour le typage ; la validation runtime
// est effectuée par les guards et le service métier.

export enum ApprovalDecision {
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
}

export interface CreateApprovalRequestDto {
  entityId: string;
  entityType: 'product' | 'price' | 'order' | 'discount' | 'stock';
  conditionValue: number;
  companyAccountId?: string | null;
}

export interface ApprovalRequestResponse {
  id: string;
  entityType: string;
  entityId: string;
  requestedBy: string;
  requestedByRole: string;
  companyAccountId?: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  approvers: ApprovalResponse[];
  createdAt: string;
  decidedAt?: string | null;
  decisionNote?: string | null;
}

export interface ApprovalResponse {
  id: string;
  requestId: string;
  approverId: string;
  approverRole: string;
  decision: 'APPROVED' | 'REJECTED';
  comment?: string | null;
  decidedAt: string;
}

export interface ProcessApprovalDecisionDto {
  requestId: string;
  decision: 'APPROVED' | 'REJECTED';
  comment?: string | null;
}

export interface ApprovalEligibilityResponse {
  requiresApproval: boolean;
  requiredRoles: string[];
  minApprovers: number;
  currentApprovers: string[];
  canRequesterApprove: boolean;
  separationOfDutyViolation: boolean;
}