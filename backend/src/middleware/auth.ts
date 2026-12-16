import type { NextFunction, Request, Response } from 'express';
import type { UserRole } from '@alada/shared';
import { prisma } from '../lib/prisma.js';
import { HttpError } from '../utils/http-error.js';
import { verifyAccessToken } from '../utils/jwt.js';

/**
 * Primary JWT authentication middleware: validates `Authorization: Bearer <jwt>`
 * and populates `req.auth`.
 */
export function authenticateJWT(req: Request, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    next(HttpError.unauthorized());
    return;
  }
  try {
    req.auth = verifyAccessToken(header.slice('Bearer '.length).trim());
    next();
  } catch {
    next(HttpError.unauthorized('Sessiýa möhleti gutardy ýa-da nädogry'));
  }
}

/** Alias kept for consistent route readability. */
export const requireAuth = authenticateJWT;

/** Optional JWT parsing (for endpoints like `/api/pharmacy-ai/analyze` or Watch telemetry). */
export function optionalAuthenticateJWT(req: Request, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) {
    try {
      req.auth = verifyAccessToken(header.slice('Bearer '.length).trim());
    } catch {
      // Ignore expired/invalid optional token
    }
  }
  next();
}

/** RBAC guard. Must be used after `authenticateJWT`. */
export function requireRole(...roles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      next(HttpError.unauthorized());
      return;
    }
    if (!roles.includes(req.auth.role)) {
      next(HttpError.forbidden());
      return;
    }
    next();
  };
}

/** Secret admin panel guard: ADMIN role + verified 6-digit secondary PIN. */
export function requireAdminPin(req: Request, _res: Response, next: NextFunction): void {
  if (req.auth?.role !== 'ADMIN') {
    next(HttpError.forbidden());
    return;
  }
  if (!req.auth.adminPinVerified) {
    next(HttpError.forbidden('Howpsuzlyk PIN-kody tassyklanmady'));
    return;
  }
  next();
}

/** Writes a structured security/admin record into `AuditLog`. */
export async function recordAuditLog(params: {
  actorUserId: string;
  action: string;
  targetEntity: string;
  targetId?: string | null;
  details?: unknown;
}): Promise<void> {
  await prisma.auditLog.create({
    data: {
      actorUserId: params.actorUserId,
      action: params.action,
      targetEntity: params.targetEntity,
      targetId: params.targetId ?? null,
      details: params.details !== undefined ? JSON.stringify(params.details) : null,
    },
  });
}

/**
 * Express middleware that automatically logs successful mutating requests
 * (`statusCode < 400`) to `AuditLog` once the response finishes.
 */
export function auditLog(
  action: string,
  targetEntity: string,
  resolveDetails?: (req: Request) => { targetId?: string | null; details?: unknown },
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    res.on('finish', () => {
      if (res.statusCode >= 200 && res.statusCode < 400 && req.auth?.sub) {
        const extra = resolveDetails?.(req) ?? {};
        const paramId = typeof req.params?.id === 'string' ? req.params.id : null;
        void recordAuditLog({
          actorUserId: req.auth.sub,
          action,
          targetEntity,
          targetId: extra.targetId ?? paramId,
          details: extra.details ?? { method: req.method, path: req.originalUrl },
        }).catch((err) => {
          console.error('[auditLog] Failed to persist audit entry:', err);
        });
      }
    });
    next();
  };
}
