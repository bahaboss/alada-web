import bcrypt from 'bcryptjs';
import { ADMIN_PIN_LENGTH } from '@alada/shared';
import { env } from '../config/env.js';

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, env.BCRYPT_ROUNDS);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

const PIN_REGEX = new RegExp(`^\\d{${ADMIN_PIN_LENGTH}}$`);

export function isValidAdminPinFormat(pin: string): boolean {
  return PIN_REGEX.test(pin);
}

export async function hashAdminPin(pin: string): Promise<string> {
  if (!isValidAdminPinFormat(pin)) {
    throw new Error(`Admin PIN must be exactly ${ADMIN_PIN_LENGTH} digits`);
  }
  return bcrypt.hash(pin, env.BCRYPT_ROUNDS);
}

export async function verifyAdminPin(pin: string, hash: string): Promise<boolean> {
  if (!isValidAdminPinFormat(pin)) return false;
  return bcrypt.compare(pin, hash);
}
