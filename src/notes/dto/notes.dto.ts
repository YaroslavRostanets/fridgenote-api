import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsNumber, IsOptional, IsUUID, Max, Min } from 'class-validator';
import { BITMAP_CHANNEL_B64_LENGTH, IsBitmapChannel } from '../bitmap.js';
import { WeatherDto } from '../../weather/dto/weather.dto.js';
import type { Note } from '../note.entity.js';

// ----------------------------- Синк ESP32 -----------------------------

export class SyncDto {
  @ApiPropertyOptional({ example: 22.4, description: '°C (BME280)' })
  @IsOptional() @IsNumber({ allowNaN: false, allowInfinity: false }) @Min(-60) @Max(100)
  temperature?: number;

  @ApiPropertyOptional({ example: 48, description: '%' })
  @IsOptional() @IsNumber({ allowNaN: false, allowInfinity: false }) @Min(0) @Max(100)
  humidity?: number;

  @ApiPropertyOptional({ example: 1018, description: 'hPa' })
  @IsOptional() @IsNumber({ allowNaN: false, allowInfinity: false }) @Min(300) @Max(1200)
  pressure?: number;

  @ApiPropertyOptional({ example: 87, description: '%' })
  @IsOptional() @IsInt() @Min(0) @Max(100)
  batteryLevel?: number;

  @ApiPropertyOptional({ format: 'uuid', nullable: true, description: 'id останньої нотатки, яку має пристрій' })
  @IsOptional() @IsUUID()
  lastKnownNoteId?: string | null;
}

export class SyncResponseDto {
  @ApiProperty({ description: 'Хоча б один акаунт додав пристрій' }) isPaired: boolean;
  @ApiProperty({ example: 'WI-7KQ9-M2XD-4FJT', description: 'Поточний код для QR (міг змінитися після reset-pairing)' })
  pairingCode: string;
  @ApiProperty({ type: String, format: 'uuid', nullable: true }) latestNoteId: string | null;
  @ApiProperty({ description: 'latestNoteId відрізняється від lastKnownNoteId' }) hasNewNote: boolean;
  @ApiProperty({ description: 'Кількість нотаток з isViewed = false' }) unreadCount: number;
  @ApiProperty({
    type: WeatherDto,
    nullable: true,
    description: 'Погода для міста пристрою (кеш бекенду до 30 хв); null — Open-Meteo недоступний',
  })
  weather: WeatherDto | null;
}

// ----------------------------- Нотатки -----------------------------

export class CreateNoteDto {
  @ApiProperty({ description: `Чорний канал, Base64 (${BITMAP_CHANNEL_B64_LENGTH} символів = 15000 байт)` })
  @IsBitmapChannel()
  black_b64: string;

  @ApiProperty({ description: `Червоний канал, Base64 (${BITMAP_CHANNEL_B64_LENGTH} символів = 15000 байт)` })
  @IsBitmapChannel()
  red_b64: string;
}

export class NoteMetaDto {
  @ApiProperty({ format: 'uuid' }) id: string;
  @ApiProperty() createdAt: Date;
  @ApiProperty() isViewed: boolean;

  static from(note: Note): NoteMetaDto {
    return { id: note.id, createdAt: note.createdAt, isViewed: note.isViewed };
  }
}

export class NotesHistoryQueryDto {
  @ApiPropertyOptional({ default: 10, minimum: 1, maximum: 30 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(30)
  limit: number = 10;
}

/** Нотатка в історії користувача: метадані + бітмапи (для прев'ю і повторної відправки). */
export class NoteHistoryItemDto {
  @ApiProperty({ format: 'uuid' }) id: string;
  @ApiProperty() createdAt: Date;
  @ApiProperty() isViewed: boolean;
  @ApiProperty() black_b64: string;
  @ApiProperty() red_b64: string;

  static from(note: Note): NoteHistoryItemDto {
    return {
      id: note.id,
      createdAt: note.createdAt,
      isViewed: note.isViewed,
      black_b64: note.blackB64,
      red_b64: note.redB64,
    };
  }
}

export class NoteBitmapDto {
  @ApiProperty({ format: 'uuid' }) id: string;
  @ApiProperty() black_b64: string;
  @ApiProperty() red_b64: string;
  @ApiProperty() createdAt: Date;

  static from(note: Note): NoteBitmapDto {
    return { id: note.id, black_b64: note.blackB64, red_b64: note.redB64, createdAt: note.createdAt };
  }
}
