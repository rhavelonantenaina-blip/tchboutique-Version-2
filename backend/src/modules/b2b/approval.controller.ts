import {
  Controller,
  Post,
  Body,
  Get,
  Query,
  UseGuards,
  Req,
  BadRequestException,
} from '@nestjs/common';
import { B2bApprovalService } from './approval.service.ts';
import {
  CreateApprovalRequestDto,
  ApprovalRequestResponse,
  ProcessApprovalDecisionDto,
  ApprovalEligibilityResponse,
} from './dto/approval.dto.ts';
import { StaffAuthGuard } from '../auth/guards/staff.guard.ts';
import { requireStaffPermissions } from '../auth/guards/staff.guard.ts';
import type { Permission, StaffRole } from '../../../../shared/types.ts';
import type { PublicStaffUser } from '../../../../shared/types.ts';
import type { AuthenticatedRequest } from '../../legacy/security/security.ts';

/**
 * Contrôleur d'approbations B2B multi-niveaux.
 *
 * Routes protégées par StaffAuthGuard + permissions granulaires.
 * Implémente la séparation des responsabilités (§7) et l'audit des actions sensibles (§8).
 */
@Controller('api/v1/b2b/approvals')
export class B2bApprovalController {
  constructor(private readonly approvalService: B2bApprovalService) {}

  @Post('eligibility')
  @UseGuards(StaffAuthGuard)
  @UseGuards(requireStaffPermissions('product.read' as Permission))
  checkEligibility(
    @Body() body: { entityType: string; conditionValue: number },
    @Req() req: AuthenticatedRequest & { staffUser: PublicStaffUser }
  ): ApprovalEligibilityResponse {
    const eligibility = this.approvalService.checkEligibility({
      entityType: body.entityType as any,
      conditionValue: body.conditionValue,
      requesterId: req.staffUser.id,
      requesterRole: req.staffUser.role as StaffRole,
    });

    return {
      requiresApproval: eligibility.requiresApproval,
      requiredRoles: eligibility.requiredRoles,
      minApprovers: eligibility.minApprovers,
      currentApprovers: eligibility.currentApprovers,
      canRequesterApprove: eligibility.canRequesterApprove,
      separationOfDutyViolation: eligibility.separationOfDutyViolation,
    };
  }

  @Post('requests')
  @UseGuards(StaffAuthGuard)
  @UseGuards(requireStaffPermissions('product.create' as Permission))
  createRequest(
    @Body() dto: CreateApprovalRequestDto,
    @Req() req: AuthenticatedRequest & { staffUser: PublicStaffUser }
  ): ApprovalRequestResponse {
    const result = this.approvalService.createRequest({
      entityType: dto.entityType,
      entityId: dto.entityId,
      requestedBy: req.staffUser.id,
      requestedByRole: req.staffUser.role as StaffRole,
      conditionValue: dto.conditionValue,
      companyAccountId: dto.companyAccountId,
    });

    return {
      id: result.request.id,
      entityType: result.request.entityType,
      entityId: result.request.entityId,
      requestedBy: result.request.requestedBy,
      requestedByRole: result.request.requestedByRole,
      companyAccountId: result.request.companyAccountId,
      status: result.request.status,
      approvers: result.request.approvers.map((a) => ({
        id: a.id,
        requestId: a.requestId,
        approverId: a.approverId,
        approverRole: a.approverRole,
        decision: a.decision,
        comment: a.comment,
        decidedAt: a.decidedAt,
      })),
      createdAt: result.request.createdAt,
      decidedAt: result.request.decidedAt,
      decisionNote: result.request.decisionNote,
    };
  }

  @Post('requests/decide')
  @UseGuards(StaffAuthGuard)
  @UseGuards(requireStaffPermissions('product.approve' as Permission))
  decide(
    @Body() dto: ProcessApprovalDecisionDto,
    @Req() req: AuthenticatedRequest & { staffUser: PublicStaffUser }
  ): ApprovalRequestResponse {
    const result = this.approvalService.decide({
      requestId: dto.requestId,
      approverId: req.staffUser.id,
      approverRole: req.staffUser.role as StaffRole,
      decision: dto.decision,
      comment: dto.comment,
    });

    return {
      id: result.request.id,
      entityType: result.request.entityType,
      entityId: result.request.entityId,
      requestedBy: result.request.requestedBy,
      requestedByRole: result.request.requestedByRole,
      companyAccountId: result.request.companyAccountId,
      status: result.request.status,
      approvers: result.request.approvers.map((a) => ({
        id: a.id,
        requestId: a.requestId,
        approverId: a.approverId,
        approverRole: a.approverRole,
        decision: a.decision,
        comment: a.comment,
        decidedAt: a.decidedAt,
      })),
      createdAt: result.request.createdAt,
      decidedAt: result.request.decidedAt,
      decisionNote: result.request.decisionNote,
    };
  }

  @Get('requests/pending')
  @UseGuards(StaffAuthGuard)
  @UseGuards(requireStaffPermissions('product.read' as Permission))
  listPending(
    @Req() req: AuthenticatedRequest & { staffUser: PublicStaffUser }
  ): ApprovalRequestResponse[] {
    const requests = this.approvalService.listPending({
      approverRole: req.staffUser.role as StaffRole,
    });

    return requests.map((r) => ({
      id: r.id,
      entityType: r.entityType,
      entityId: r.entityId,
      requestedBy: r.requestedBy,
      requestedByRole: r.requestedByRole,
      companyAccountId: r.companyAccountId,
      status: r.status,
      approvers: r.approvers.map((a) => ({
        id: a.id,
        requestId: a.requestId,
        approverId: a.approverId,
        approverRole: a.approverRole,
        decision: a.decision,
        comment: a.comment,
        decidedAt: a.decidedAt,
      })),
      createdAt: r.createdAt,
      decidedAt: r.decidedAt,
      decisionNote: r.decisionNote,
    }));
  }
}