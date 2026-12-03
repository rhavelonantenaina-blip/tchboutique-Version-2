import { CanActivate, ExecutionContext, Injectable, UnauthorizedException, ForbiddenException } from '@nestjs/common';
import { parseCookies, verifySessionToken } from '../../../legacy/security/security.ts';
import { dbStore } from '../../../infrastructure/persistence/techboutique.store.ts';
import type { AuthenticatedRequest } from '../../../legacy/security/security.ts';
import type { Permission, PublicStaffUser } from '../../../../../shared/types.ts';
import { hasPermission } from '../../../../../shared/rules.ts';

function readStaffTokens(req: AuthenticatedRequest): Array<{ token: string; transport: 'bearer' | 'cookie' }> {
  const candidates: Array<{ token: string; transport: 'bearer' | 'cookie' }> = [];
  const auth = req.headers.authorization;
  if (auth?.startsWith('Bearer ')) candidates.push({ token: auth.slice(7).trim(), transport: 'bearer' });
  const cookies = parseCookies(req.headers.cookie);
  if (cookies.tb_session) candidates.push({ token: cookies.tb_session, transport: 'cookie' });
  return candidates;
}

/**
 * NestJS staff authentication guard. Resolves the staff user from a Bearer or
 * cookie session token, validates the server-side session, enforces CSRF for
 * cookie-authenticated writes, and attaches req.staffUser.
 */
@Injectable()
export class StaffAuthGuard implements CanActivate {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const candidates = readStaffTokens(req);
    if (candidates.length === 0) throw new UnauthorizedException('Session authentifiée requise.');

    let resolved: (typeof candidates)[number] | undefined;
    for (const candidate of candidates) {
      const payload = verifySessionToken(candidate.token);
      if (!payload || payload.role === 'CLIENT') continue;
      const user = dbStore.getPublicUserById(payload.userId);
      if (!user?.active || !(await dbStore.resolveStaffSessionDurably(payload.userId, payload.sessionId))) continue;
      resolved = candidate;
      break;
    }
    if (!resolved) throw new UnauthorizedException('Session invalide, révoquée ou expirée.');

    const payload = verifySessionToken(resolved.token)!;
    const user = dbStore.getPublicUserById(payload.userId)!;

    if (resolved.transport === 'cookie' && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
      const cookies = parseCookies(req.headers.cookie);
      const csrfCookie = cookies.tb_csrf;
      const csrfHeader = req.headers['x-csrf-token'];
      if (!csrfCookie || typeof csrfHeader !== 'string' || csrfHeader !== csrfCookie) {
        throw new ForbiddenException('Jeton CSRF invalide ou manquant.');
      }
    }

    req.staffUser = user as PublicStaffUser;
    req.staffSessionId = payload.sessionId;
    req.authTransport = resolved.transport;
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
