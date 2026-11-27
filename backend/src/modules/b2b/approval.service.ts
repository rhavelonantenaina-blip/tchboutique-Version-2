import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { Inject } from '@nestjs/common';
import {
  checkApprovalEligibility,
  processApprovalDecision,
} from '../../../../shared/rules.ts';
import type {
  ApprovalRequest,
  ApprovalRule,
  ApprovalEligibility,
  StaffRole,
} from '../../../../shared/types.ts';
import { StoreRepository } from '../../infrastructure/persistence/store.repository.ts';

/**
 * Service de gestion des approbations multi-niveaux (Séparation des responsabilités §7).
 *
 * Gère :
 *  - Vérification d'éligibilité (qui peut approuver, combien d'approbateurs requis)
 *  - Enregistrement des décisions d'approbation/rejet
 *  - Blocage en cas de conflit d'intérêt (demandeur = approbateur)
 */
@Injectable()
export class B2bApprovalService {
  constructor(@Inject(StoreRepository) private readonly storeRepository: StoreRepository) {}

  /**
   * Vérifie si une action nécessite une approbation et qui peut la valider.
   */
  checkEligibility(params: {
    entityType: ApprovalRule['entityType'];
    conditionValue: number;
    requesterId: string;
    requesterRole: StaffRole;
  }): ApprovalEligibility {
    const snapshot = this.storeRepository.snapshot;
    const rules: ApprovalRule[] = (snapshot as any).approvalRules ?? [];

    return checkApprovalEligibility({
      entityType: params.entityType,
      conditionValue: params.conditionValue,
      requesterId: params.requesterId,
      requesterRole: params.requesterRole,
      rules,
      existingApprovers: [],
    });
  }

  /**
   * Crée une demande d'approbation.
   */
  createRequest(params: {
    entityType: ApprovalRequest['entityType'];
    entityId: string;
    requestedBy: string;
    requestedByRole: StaffRole;
    conditionValue: number;
    companyAccountId?: string | null;
  }): { request: ApprovalRequest; requiresApproval: boolean; eligibility: ApprovalEligibility } {
    const snapshot = this.storeRepository.snapshot;
    const rules: ApprovalRule[] = (snapshot as any).approvalRules ?? [];
    const existingRequests: ApprovalRequest[] = (snapshot as any).approvalRequests ?? [];

    const eligibility = checkApprovalEligibility({
      entityType: params.entityType,
      conditionValue: params.conditionValue,
      requesterId: params.requestedBy,
      requesterRole: params.requestedByRole,
      rules,
      existingApprovers: [],
    });

    const request: ApprovalRequest = {
      id: `apprq_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
      entityType: params.entityType,
      entityId: params.entityId,
      requestedBy: params.requestedBy,
      requestedByRole: params.requestedByRole,
      companyAccountId: params.companyAccountId ?? null,
      status: eligibility.requiresApproval ? 'PENDING' : 'APPROVED',
      approvers: [],
      createdAt: new Date().toISOString(),
    };

    // Persist en mémoire (à remplacer par une vraie DB en production)
    (snapshot as any).approvalRequests = [...existingRequests, request];

    return { request, requiresApproval: eligibility.requiresApproval, eligibility };
  }

  /**
   * Enregistre une décision d'approbation ou de rejet.
   * Applique la séparation des responsabilités et les seuils d'approbation.
   */
  decide(params: {
    requestId: string;
    approverId: string;
    approverRole: StaffRole;
    decision: 'APPROVED' | 'REJECTED';
    comment?: string | null;
  }): { request: ApprovalRequest; isFinal: boolean; reason?: string } {
    const snapshot = this.storeRepository.snapshot;
    const rules: ApprovalRule[] = (snapshot as any).approvalRules ?? [];
    const requests: ApprovalRequest[] = (snapshot as any).approvalRequests ?? [];

    const request = requests.find((r) => r.id === params.requestId);
    if (!request) {
      throw new NotFoundException('Demande d\'approbation introuvable.');
    }

    const result = processApprovalDecision({
      request,
      approverId: params.approverId,
      approverRole: params.approverRole,
      decision: params.decision,
      comment: params.comment,
      rules,
    });

    if (!result.isFinal && result.reason) {
      throw new BadRequestException(result.reason);
    }

    // Mettre à jour la demande dans le snapshot
    const updatedRequests = requests.map((r) => (r.id === params.requestId ? result.request : r));
    (snapshot as any).approvalRequests = updatedRequests;

    return { request: result.request, isFinal: result.isFinal, reason: result.reason };
  }

  /**
   * Liste les demandes en attente pour un rôle donné.
   */
  listPending(params: { approverRole: StaffRole }): ApprovalRequest[] {
    const snapshot = this.storeRepository.snapshot;
    const requests: ApprovalRequest[] = (snapshot as any).approvalRequests ?? [];
    const rules: ApprovalRule[] = (snapshot as any).approvalRules ?? [];

    return requests.filter((r) => {
      if (r.status !== 'PENDING') return false;
      const matchingRule = rules.find(
        (rule) => rule.active && rule.entityType === r.entityType && rule.requiredRoles.includes(params.approverRole)
      );
      return !!matchingRule;
    });
  }
}