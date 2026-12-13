import {
  generateDeviceToken,
  generatePairingCode,
  isDeviceOnline,
  normalizePairingCode,
  ONLINE_THRESHOLD_MS,
  PAIRING_CODE_PATTERN,
} from './device-codes.js';

describe('device codes', () => {
  it('generates long pairing codes like WI-7KQ9-M2XD-4FJT', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 1000; i++) {
      const code = generatePairingCode();
      expect(code).toMatch(PAIRING_CODE_PATTERN);
      seen.add(code);
    }
    expect(seen.size).toBe(1000);
  });

  it('normalizes typed input', () => {
    expect(normalizePairingCode('WI-7KQ9-M2XD-4FJT')).toBe('WI-7KQ9-M2XD-4FJT');
    expect(normalizePairingCode(' wi 7kq9 m2xd 4fjt ')).toBe('WI-7KQ9-M2XD-4FJT');
    expect(normalizePairingCode('7KQ9M2XD4FJT')).toBe('WI-7KQ9-M2XD-4FJT');
    // O -> 0, I/L -> 1 (Crockford)
    expect(normalizePairingCode('WI-OKQ9-M2XD-4FJI')).toBe('WI-0KQ9-M2XD-4FJ1');
  });

  it('leaves wrong formats for validation to reject', () => {
    expect(normalizePairingCode('WI-4829')).not.toMatch(PAIRING_CODE_PATTERN);
    expect(normalizePairingCode('WI-UUUU-UUUU-UUUU')).not.toMatch(PAIRING_CODE_PATTERN);
  });

  it('generates 64-hex device tokens', () => {
    const a = generateDeviceToken();
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(generateDeviceToken()).not.toBe(a);
  });

  it('is online for less than 65 minutes after last sync', () => {
    const now = new Date('2026-11-29T12:00:00Z');
    expect(isDeviceOnline(null, now)).toBe(false);
    expect(isDeviceOnline(new Date(now.getTime() - 64 * 60 * 1000), now)).toBe(true);
    expect(isDeviceOnline(new Date(now.getTime() - ONLINE_THRESHOLD_MS), now)).toBe(false);
  });
});
