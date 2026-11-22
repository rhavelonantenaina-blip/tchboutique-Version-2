import { CanActivate, ExecutionContext, Injectable, UnauthorizedException, ForbiddenException } from '@nestjs/common';
import { parseCookies, verifySessionToken } from '../../../legacy/security/security.ts';
import { dbStore } from '../../../infrastructure/persistence/techboutique.store.ts';
import type { AuthenticatedRequest } from '../../../legacy/security/security.ts';
import type { Permission, PublicStaffUser } from '../../../../../shared/types.ts';
import { hasPermission } from '../../../../../shared/rules.ts';

function readStaffToken(req: AuthenticatedRequest): { token: string; transport: 'bearer' | 'cookie' } | null {
  const auth = req.headers.authorization;
  if (auth?.startsWith('Bearer ')) return { token: auth.slice(7).trim(), transport: 'bearer' };
  const cookies = parseCookies(req.headers.cookie);
  if (cookies.tb_session) return { token: cookies.tb_session, transport: 'cookie' };
  return null;
}

/**
 * NestJS staff authentication guard. Resolves the staff user from a Bearer or
 * cookie session token, validates the server-side session, enforces CSRF for
 * cookie-authenticated writes, and attaches req.staffUser.
 */
@Injectable()
export class StaffAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const found = readStaffToken(req);
    if (!found) throw new UnauthorizedException('Session authentifiée requise.');

    const payload = verifySessionToken(found.token);
    if (!payload || payload.role === 'CLIENT') {
      throw new UnauthorizedException('Session invalide ou expirée.');
    }
    const user = dbStore.getPublicUserById(payload.userId);
    if (!user || !user.active) {
      throw new UnauthorizedException('Compte utilisateur inactif ou introuvable.');
    }
    if (!dbStore.resolveStaffSession(payload.userId, payload.sessionId)) {
      throw new UnauthorizedException('Session staff révoquée ou expirée.');
    }

    if (found.transport === 'cookie' && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
      const cookies = parseCookies(req.headers.cookie);
      const csrfCookie = cookies.tb_csrf;
      const csrfHeader = req.headers['x-csrf-token'];
      if (!csrfCookie || typeof csrfHeader !== 'string' || csrfHeader !== csrfCookie) {
        throw new ForbiddenException('Jeton CSRF invalide ou manquant.');
      }
    }

    req.staffUser = user as PublicStaffUser;
    req.staffSessionId = payload.sessionId;
    req.authTransport = found.transport;
    return true;
  }
}

/**
 * Permission guard. Apply after StaffAuthGuard. Attaches required permissions
 * to the request context via a small factory to avoid metadata plumbing.
 */
export function requireStaffPermissions(...required: Permission[]) {
  return class PermissionGuard implements CanActivate {
    canActivate(context: ExecutionContext): boolean {
      const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
      const user = req.staffUser;
      if (!user) throw new UnauthorizedException('Authentification requise.');
      const ok = required.every((perm) => hasPermission(user, perm));
      if (!ok) {
        throw new ForbiddenException({
          error: 'Permissions insuffisantes pour cette opération.',
          requiredPermissions: required,
        });
      }
      return true;
    }
  };
}