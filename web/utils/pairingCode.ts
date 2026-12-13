/** Той самий формат, що й у fridgenote-api: WI-XXXX-XXXX-XXXX (Crockford Base32). */
const BODY_LENGTH = 12

export const PAIRING_CODE_PATTERN = /^WI-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/

/** Регістр, пробіли й дефіси не важливі; O -> 0, I/L -> 1. */
export function normalizePairingCode(input: string): string {
  let body = input.toUpperCase().replace(/[^0-9A-Z]/g, '')
  if (body.startsWith('WI')) body = body.slice(2)
  body = body.replace(/O/g, '0').replace(/[IL]/g, '1').slice(0, BODY_LENGTH)
  const groups = body.match(/.{1,4}/g) ?? []
  return ['WI', ...groups].join('-')
}

export function isValidPairingCode(code: string): boolean {
  return PAIRING_CODE_PATTERN.test(code)
}

/** Для демо-режиму. */
export function randomPairingCode(): string {
  const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
  let body = ''
  const bytes = crypto.getRandomValues(new Uint8Array(BODY_LENGTH))
  for (const byte of bytes) body += alphabet[byte % 32]
  return normalizePairingCode(body)
}

