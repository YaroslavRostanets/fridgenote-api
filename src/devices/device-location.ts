import { registerDecorator, type ValidationOptions } from 'class-validator';

/** Місто погоди для нового пристрою і при прив'язці без вибору міста. */
export const DEFAULT_LOCATION = {
  city: 'Київ',
  latitude: 50.4501,
  longitude: 30.5234,
  timezone: 'Europe/Kyiv',
} as const;

export interface DeviceLocation {
  city: string;
  latitude: number;
  longitude: number;
  timezone: string;
}

/** IANA-зона, яку знає Node (і, відповідно, Open-Meteo): "Europe/Kyiv", "UTC". */
export function isIanaTimezone(value: unknown): value is string {
  if (typeof value !== 'string' || value.length === 0 || value.length > 64) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export function IsIanaTimezone(options?: ValidationOptions): PropertyDecorator {
  return (target, propertyName) =>
    registerDecorator({
      name: 'isIanaTimezone',
      target: target.constructor,
      propertyName: propertyName as string,
      options: { message: '$property must be an IANA time zone such as Europe/Kyiv', ...options },
      validator: { validate: isIanaTimezone },
    });
}
