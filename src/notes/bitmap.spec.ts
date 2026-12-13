import { BITMAP_CHANNEL_B64_LENGTH, BITMAP_CHANNEL_BYTES, isValidBitmapChannel } from './bitmap.js';

const channel = (bytes: number, fill = 0xaa) => Buffer.alloc(bytes, fill).toString('base64');

describe('isValidBitmapChannel', () => {
  it('describes a 400x300 1-bpp screen', () => {
    expect(BITMAP_CHANNEL_BYTES).toBe(15000);
    expect(BITMAP_CHANNEL_B64_LENGTH).toBe(20000);
  });

  it('accepts Base64 of exactly 15000 bytes', () => {
    expect(isValidBitmapChannel(channel(15000))).toBe(true);
  });

  it('rejects other sizes', () => {
    expect(isValidBitmapChannel(channel(14999))).toBe(false);
    expect(isValidBitmapChannel(channel(15001))).toBe(false);
    expect(isValidBitmapChannel('')).toBe(false);
  });

  it('rejects non-Base64 characters of the right length', () => {
    const bad = channel(15000).slice(0, -1) + '!';
    expect(bad).toHaveLength(20000);
    expect(isValidBitmapChannel(bad)).toBe(false);
  });

  it('rejects non-strings', () => {
    expect(isValidBitmapChannel(undefined)).toBe(false);
    expect(isValidBitmapChannel(123)).toBe(false);
  });
});
