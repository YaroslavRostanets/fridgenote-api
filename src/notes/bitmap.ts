import { registerDecorator } from 'class-validator';
import type { ValidationOptions } from 'class-validator';

export const SCREEN_WIDTH = 400;
export const SCREEN_HEIGHT = 300;
/** 1 біт на піксель: 400 * 300 / 8 */
export const BITMAP_CHANNEL_BYTES = (SCREEN_WIDTH * SCREEN_HEIGHT) / 8; // 15000
/** Base64 від 15000 байт без переносів: 20000 символів (15000 ділиться на 3 — без '='). */
export const BITMAP_CHANNEL_B64_LENGTH = Math.ceil(BITMAP_CHANNEL_BYTES / 3) * 4; // 20000

const STRICT_BASE64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;

/** Строгий Base64 (Buffer.from сам по собі ігнорує сміття) і рівно 15000 байт після декодування. */
export function isValidBitmapChannel(value: unknown): value is string {
  if (typeof value !== 'string' || value.length !== BITMAP_CHANNEL_B64_LENGTH) return false;
  if (!STRICT_BASE64.test(value)) return false;
  return Buffer.from(value, 'base64').length === BITMAP_CHANNEL_BYTES;
}

export function IsBitmapChannel(options?: ValidationOptions): PropertyDecorator {
  return (target: object, propertyName: string | symbol) => {
    registerDecorator({
      name: 'isBitmapChannel',
      target: target.constructor,
      propertyName: String(propertyName),
      options: {
        message: `$property must be Base64 of exactly ${BITMAP_CHANNEL_BYTES} bytes (${SCREEN_WIDTH}x${SCREEN_HEIGHT}, 1 bpp)`,
        ...options,
      },
      validator: { validate: isValidBitmapChannel },
    });
  };
}
