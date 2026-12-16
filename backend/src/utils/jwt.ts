import jwt, { type SignOptions } from 'jsonwebtoken';
import { z } from 'zod';
import { Region, UserRole, type AuthTokenPayload } from '@alada/shared';
import { env } from '../config/env.js';

const TokenPayloadSchema = z.object({
  sub: z.string().min(1),
  role: z.enum(Object.values(UserRole) as [UserRole, ...UserRole[]]),
  region: z.enum(Object.values(Region) as [Region, ...Region[]]),
  adminPinVerified: z.boolean().optional(),
});

export function signAccessToken(payload: AuthTokenPayload): string {
  const options: SignOptions = {
    expiresIn: env.JWT_EXPIRES_IN as NonNullable<SignOptions['expiresIn']>,
    issuer: 'alada-backend',
  };
  return jwt.sign({ ...payload }, env.JWT_SECRET, options);
}

/** Verifies signature/expiry and validates claim shape. Throws on any failure. */
export function verifyAccessToken(token: string): AuthTokenPayload {
  const decoded = jwt.verify(token, env.JWT_SECRET, { issuer: 'alada-backend' });
  return TokenPayloadSchema.parse(decoded);
}
