import { Injectable, NestMiddleware } from '@nestjs/common';
import type { Request, Response, NextFunction } from 'express';
import { createSlidingWindowRateLimiter } from '../legacy/security/security.ts';

/**
 * Rate limiting middleware for NestJS public endpoints.
 * Applies sliding window rate limiting to prevent abuse.
 */
@Injectable()
export class PublicRateLimitMiddleware implements NestMiddleware {
  private readonly publicWriteLimiter = createSlidingWindowRateLimiter('nest-public-write', 40, 60_000);
  private readonly webhookLimiter = createSlidingWindowRateLimiter('webhook', 60, 60_000);

  use(req: Request, res: Response, next: NextFunction) {
    // Nest may mount this middleware below its original route prefix. `path`
    // can then be only `/`, while `originalUrl` always retains the full API URL.
    const path = req.originalUrl.split('?', 1)[0] ?? req.path;

    // Apply webhook rate limit to webhook endpoints
    if (path.startsWith('/api/v1/webhooks/payments')) {
      this.webhookLimiter(req, res, next);
      return;
    }

    // Apply public write rate limit to checkout endpoints
    if (
      path.startsWith('/api/v1/public/orders') ||
      path.startsWith('/api/v1/public/cart')
    ) {
      this.publicWriteLimiter(req, res, next);
      return;
    }

    // No rate limit for other endpoints
    next();
  }
}
