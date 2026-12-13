import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { isDeviceOnline, normalizePairingCode, PAIRING_CODE_PATTERN } from '../device-codes.js';
import { IsIanaTimezone } from '../device-location.js';
import type { Device } from '../device.entity.js';

export const COLOR_MODES = ['bw', 'bwr', 'bwy'] as const;
export type ColorMode = (typeof COLOR_MODES)[number];

/** Параметри екрану з тіла register (усі необов'язкові). */
export type DisplayInfo = Pick<RegisterDeviceDto, 'model' | 'width' | 'height' | 'colorMode'>;

export class RegisterDeviceDto {
  @ApiProperty({ example: 'A1B2C3D4E5F6', description: 'Унікальний ID ESP32 (eFuse MAC тощо)' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9:_-]+$/, { message: 'hardwareId may contain only letters, digits, ":", "_" and "-"' })
  hardwareId: string;

  @ApiPropertyOptional({ example: 'GDEY042Z98', description: 'Модель E-Ink панелі' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  @Matches(/^[A-Za-z0-9_.-]+$/, { message: 'model may contain only letters, digits, "_", "." and "-"' })
  model?: string;

  @ApiPropertyOptional({ example: 400, description: 'Ширина екрану, px' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(4096)
  width?: number;

  @ApiPropertyOptional({ example: 300, description: 'Висота екрану, px' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(4096)
  height?: number;

  @ApiPropertyOptional({ enum: COLOR_MODES, example: 'bwr', description: 'bw / bwr (чорний+червоний) / bwy' })
  @IsOptional()
  @IsIn(COLOR_MODES)
  colorMode?: ColorMode;
}

export class RegisterDeviceResponseDto {
  @ApiProperty({ description: 'Секрет для заголовка x-device-token' })
  deviceToken: string;

  @ApiProperty({ description: 'Чи додав пристрій собі хоча б один акаунт' })
  isPaired: boolean;

  @ApiProperty({ example: 'WI-7KQ9-M2XD-4FJT', description: 'Постійний код для QR на екрані' })
  pairingCode: string;
}

export class ResetPairingResponseDto {
  @ApiProperty({ example: false })
  isPaired: boolean;

  @ApiProperty({ example: 'WI-7KQ9-M2XD-4FJT', description: 'Новий код; старий QR більше не працює' })
  pairingCode: string;
}

const LOCATION_FIELDS = ['city', 'latitude', 'longitude', 'timezone'] as const;

/** Місто погоди передається лише цілим: city + latitude + longitude + timezone (або нічого з них). */
const hasLocation = (dto: object) =>
  LOCATION_FIELDS.some((field) => (dto as Record<string, unknown>)[field] !== undefined);

/** Назва й місто погоди — спільні для прив'язки і налаштувань пристрою; зміна бачать усі, хто додав магніт. */
export class DeviceSettingsDto {
  @ApiPropertyOptional({ example: 'Kitchen Magnet', maxLength: 64 })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsNotEmpty()
  @MaxLength(64)
  name?: string;

  @ApiPropertyOptional({ example: 'Львів', maxLength: 120, description: 'Разом з latitude, longitude і timezone' })
  @ValidateIf(hasLocation)
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsNotEmpty()
  @MaxLength(120)
  city?: string;

  @ApiPropertyOptional({ example: 49.8383, minimum: -90, maximum: 90 })
  @ValidateIf(hasLocation)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(-90)
  @Max(90)
  latitude?: number;

  @ApiPropertyOptional({ example: 24.0232, minimum: -180, maximum: 180 })
  @ValidateIf(hasLocation)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(-180)
  @Max(180)
  longitude?: number;

  @ApiPropertyOptional({ example: 'Europe/Kyiv', description: 'IANA time zone' })
  @ValidateIf(hasLocation)
  @IsIanaTimezone()
  timezone?: string;
}

/** Колонки Device з налаштувань; відсутні поля не чіпаємо. */
export function settingsColumns(dto: DeviceSettingsDto): Partial<Device> {
  const columns: Partial<Device> = {};
  if (dto.name !== undefined) columns.name = dto.name;
  if (hasLocation(dto)) {
    columns.city = dto.city!;
    columns.latitude = dto.latitude!;
    columns.longitude = dto.longitude!;
    columns.timezone = dto.timezone!;
  }
  return columns;
}

/**
 * Без міста пристрій лишається на тому, що вже вибрано (для нового — Київ, дефолт колонок).
 */
export class PairDeviceDto extends DeviceSettingsDto {
  @ApiProperty({
    example: 'WI-7KQ9-M2XD-4FJT',
    description: 'Код з QR на магніті; регістр, пробіли й дефіси не важливі',
  })
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? normalizePairingCode(value) : value))
  @Matches(PAIRING_CODE_PATTERN, { message: 'pairingCode must look like WI-XXXX-XXXX-XXXX' })
  pairingCode: string;
}

export class UpdateDeviceDto extends DeviceSettingsDto {}

export class DeviceResponseDto {
  @ApiProperty({ format: 'uuid' }) id: string;
  @ApiProperty() hardwareId: string;
  @ApiProperty() name: string;
  @ApiProperty({ example: 'WI-7KQ9-M2XD-4FJT', description: 'Можна передати іншій людині, щоб вона теж додала магніт' })
  pairingCode: string;
  @ApiProperty({ type: Number, nullable: true, description: '%' }) batteryLevel: number | null;
  @ApiProperty({ type: Number, nullable: true, description: '°C' }) temperature: number | null;
  @ApiProperty({ type: Number, nullable: true, description: '%' }) humidity: number | null;
  @ApiProperty({ type: Number, nullable: true, description: 'hPa' }) pressure: number | null;
  @ApiProperty({ example: 'Київ', description: 'Місто погоди' }) city: string;
  @ApiProperty({ example: 50.4501 }) latitude: number;
  @ApiProperty({ example: 30.5234 }) longitude: number;
  @ApiProperty({ example: 'Europe/Kyiv' }) timezone: string;
  @ApiProperty({ type: Date, nullable: true }) lastSeenAt: Date | null;
  @ApiProperty({ description: 'lastSeenAt менше ніж 65 хв тому' }) isOnline: boolean;

  static from(device: Device, now: Date = new Date()): DeviceResponseDto {
    return {
      id: device.id,
      hardwareId: device.hardwareId,
      name: device.name,
      pairingCode: device.pairingCode,
      city: device.city,
      latitude: device.latitude,
      longitude: device.longitude,
      timezone: device.timezone,
      batteryLevel: device.batteryLevel,
      temperature: device.temperature,
      humidity: device.humidity,
      pressure: device.pressure,
      lastSeenAt: device.lastSeenAt,
      isOnline: isDeviceOnline(device.lastSeenAt, now),
    };
  }
}
