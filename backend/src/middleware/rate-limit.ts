import type { NextFunction, Request, Response } from 'express';
import { HttpError } from '../utils/http-error.js';

export interface RateLimiterOptions {
  /** Sliding window duration in milliseconds. */
  windowMs: number;
  /** Max allowed requests within `windowMs` per client key. */
  max: number;
  /** Namespace so separate limiters do not share counters. */
  keyPrefix: string;
  /** User-facing Turkmen message returned on HTTP 429. */
  messageTk: string;
}

interface BucketEntry {
  timestamps: number[];
}

const buckets = new Map<string, BucketEntry>();

// Periodic sweep of expired rate-limit buckets (.unref() so it never keeps Node alive)
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of buckets.entries()) {
    if (entry.timestamps.length === 0 || now - entry.timestamps[entry.timestamps.length - 1] > 3600_000) {
      buckets.delete(key);
    }
  }
}, 5 * 60_000).unref();

function resolveClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

/**
 * Standards-compliant Express sliding-window rate limiter emitting `RateLimit-*`
 * and `Retry-After` headers and returning localized Turkmen 429 errors.
 */
export function createRateLimiter(options: RateLimiterOptions) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    const ip = resolveClientIp(req);
    const key = `${options.keyPrefix}:${ip}`;

    const entry = buckets.get(key) ?? { timestamps: [] };
    const cutoff = now - options.windowMs;
    entry.timestamps = entry.timestamps.filter((t) => t > cutoff);

    const remaining = Math.max(0, options.max - entry.timestamps.length - 1);
    const resetSeconds =
      entry.timestamps.length > 0
        ? Math.max(1, Math.ceil((entry.timestamps[0] + options.windowMs - now) / 1000))
        : Math.ceil(options.windowMs / 1000);

    res.setHeader('RateLimit-Limit', String(options.max));
    res.setHeader('RateLimit-Remaining', String(Math.max(0, options.max - entry.timestamps.length)));
    res.setHeader('RateLimit-Reset', String(resetSeconds));

    if (entry.timestamps.length >= options.max) {
      res.setHeader('Retry-After', String(resetSeconds));
      next(new HttpError(429, 'TOO_MANY_REQUESTS', options.messageTk, { retryAfterSeconds: resetSeconds }));
      return;
    }

    entry.timestamps.push(now);
    buckets.set(key, entry);
    res.setHeader('RateLimit-Remaining', String(remaining));
    next();
  };
}

/** Strict brute-force limiter for `/api/auth/admin-login` and `/api/auth/admin/verify-pin`. */
export const adminPinRateLimiter = createRateLimiter({
  keyPrefix: 'admin-pin',
  windowMs: 15 * 60 * 1000,
  max: 10,
  messageTk:
    'Howpsuzlyk çäklendirmesi: Admin PIN synanyşyklarynyň sany çäkden geçdi. 15 minutdan gaýtadan synanyşyň.',
});

/** General authentication rate limiter for `/api/auth/*`. */
export const authRateLimiter = createRateLimiter({
  keyPrefix: 'auth-general',
  windowMs: 15 * 60 * 1000,
  max: 60,
  messageTk:
    'Gaty köp giriş ýa-da hasaba alyş synanyşygy edildi. Biraz garaşyp gaýtadan synanyşyň.',
});
