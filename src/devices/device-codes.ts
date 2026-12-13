import { randomBytes, randomInt } from 'node:crypto';

/** Crockford Base32: без I, L, O, U — не плутаються при ручному введенні. */
const CODE_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const CODE_CHARS = 12; // 12 * 5 біт = 60 біт — перебрати неможливо

export const PAIRING_CODE_PREFIX = 'WI';
export const PAIRING_CODE_PATTERN = /^WI-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/;

/** Пристрій вважається онлайн, якщо синхронізувався за останні 65 хв. */
export const ONLINE_THRESHOLD_MS = 65 * 60 * 1000;

/** "WI-7KQ9-M2XD-4FJT": 12 криптографічно випадкових символів Crockford Base32. */
export function generatePairingCode(): string {
  let body = '';
  for (let i = 0; i < CODE_CHARS; i++) body += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return formatCode(body);
}

/**
 * Приводить введене до канонічного вигляду: регістр, пробіли й дефіси не важливі,
 * O -> 0, I/L -> 1. "wi 7kq9 m2xd 4fjt" -> "WI-7KQ9-M2XD-4FJT".
 * Невідомий формат повертається як є (і відсікається валідацією).
 */
export function normalizePairingCode(input: string): string {
  let value = input.toUpperCase().replace(/[\s-]/g, '');
  if (value.startsWith(PAIRING_CODE_PREFIX)) value = value.slice(PAIRING_CODE_PREFIX.length);
  value = value.replace(/O/g, '0').replace(/[IL]/g, '1');
  return value.length === CODE_CHARS ? formatCode(value) : input.trim().toUpperCase();
}

function formatCode(body: string): string {
  return `${PAIRING_CODE_PREFIX}-${body.slice(0, 4)}-${body.slice(4, 8)}-${body.slice(8, 12)}`;
}

/** 256-бітний секрет пристрою, 64 hex-символи. */
export function generateDeviceToken(): string {
  return randomBytes(32).toString('hex');
}

export function isDeviceOnline(lastSeenAt: Date | null, now: Date = new Date()): boolean {
  return lastSeenAt !== null && now.getTime() - lastSeenAt.getTime() < ONLINE_THRESHOLD_MS;
}
