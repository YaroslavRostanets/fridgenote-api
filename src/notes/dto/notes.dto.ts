import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayNotEmpty, IsArray, IsInt, IsNumber, IsOptional, IsUUID, Max, Min } from 'class-validator';
import { BITMAP_CHANNEL_B64_LENGTH, IsBitmapChannel } from '../bitmap.js';
import { WeatherDto } from '../../weather/dto/weather.dto.js';
import { NOTE_STATUSES } from '../note.entity.js';
import type { Note, NoteStatus } from '../note.entity.js';
import type { NotesHistoryPage } from '../notes.service.js';

// ----------------------------- Синк ESP32 -----------------------------

/** Черга магніта — до 10 нотаток; решта — запас. */
export const MAX_CACHED_IDS = 50;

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

  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    isArray: true,
    maxItems: MAX_CACHED_IDS,
    description: 'Нотатки, чиї бітмапи вже є в пам’яті магніта: їх повертаємо без бітмапів, з cached: true',
  })
  @IsOptional() @IsArray() @ArrayMaxSize(MAX_CACHED_IDS) @IsUUID(undefined, { each: true })
  cachedIds?: string[];
}

/** Нотатка з бітмапами для рендеру на E-Ink. */
export class NoteBitmapDto {
  @ApiProperty({ format: 'uuid' }) id: string;
  @ApiProperty() black_b64: string;
  @ApiProperty() red_b64: string;
  @ApiProperty() createdAt: Date;

  static from(note: Note): NoteBitmapDto {
    return { id: note.id, black_b64: note.blackB64, red_b64: note.redB64, createdAt: note.createdAt };
  }
}

/** Непрочитана нотатка у відповіді синку: з бітмапами або, якщо вона вже є на магніті, лише cached: true. */
export class UnreadMessageDto {
  @ApiProperty({ format: 'uuid' }) id: string;
  @ApiProperty() createdAt: Date;
  @ApiPropertyOptional({ description: 'Немає, якщо cached' }) black_b64?: string;
  @ApiPropertyOptional({ description: 'Немає, якщо cached' }) red_b64?: string;
  @ApiPropertyOptional({ enum: [true], description: 'Бітмапи вже на магніті (id був у cachedIds)' }) cached?: true;
}

/** Місто погоди пристрою (для офлайн-кешу магніта). */
export class SyncLocationDto {
  @ApiProperty({ example: 'Львів' }) city: string;
  @ApiProperty({ example: 49.8383 }) latitude: number;
  @ApiProperty({ example: 24.0232 }) longitude: number;
  @ApiProperty({ example: 'Europe/Kyiv' }) timezone: string;
}

export class SyncResponseDto {
  @ApiProperty({ description: 'Хоча б один акаунт додав пристрій' }) isPaired: boolean;
  @ApiProperty({ example: 'WI-7KQ9-M2XD-4FJT', description: 'Поточний код для QR (міг змінитися після reset-pairing)' })
  pairingCode: string;
  @ApiProperty({ description: 'Усього непрочитаних (може бути більше, ніж у unreadMessages)' }) unreadCount: number;
  @ApiProperty({
    type: WeatherDto,
    nullable: true,
    description: 'Погода для міста пристрою (кеш бекенду до 30 хв); null — Open-Meteo недоступний',
  })
  weather: WeatherDto | null;
  @ApiProperty({ type: SyncLocationDto }) location: SyncLocationDto;
  @ApiProperty({ example: 1797330000, description: 'Поточний час сервера, Unix-секунди UTC — для годинника магніта' })
  serverTime: number;
  @ApiProperty({
    type: UnreadMessageDto,
    isArray: true,
    description: 'Непрочитані нотатки, найстаріші спочатку, до 10; порожній масив, якщо пристрій не прив’язаний',
  })
  unreadMessages: UnreadMessageDto[];
}

/** Скільки id приймає одне підтвердження (черга магніта — до 10, решта — запас після офлайну). */
export const MAX_READ_IDS = 100;

export class MarkReadDto {
  @ApiProperty({ type: String, format: 'uuid', isArray: true, maxItems: MAX_READ_IDS })
  @IsArray() @ArrayNotEmpty() @ArrayMaxSize(MAX_READ_IDS) @IsUUID(undefined, { each: true })
  messageIds: string[];
}

export class MarkReadResponseDto {
  @ApiProperty({ description: 'Скільки нотаток щойно стали прочитаними (повтори і чужі id не рахуються)' })
  updated: number;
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
  @ApiProperty({ description: 'Магніт уже завантажив нотатку' }) isViewed: boolean;
  @ApiProperty({ enum: NOTE_STATUSES, description: 'pending — чекає синку, delivered — на магніті, read — прочитано' })
  status: NoteStatus;
  @ApiProperty({ type: Date, nullable: true }) deliveredAt: Date | null;
  @ApiProperty({ type: Date, nullable: true }) readAt: Date | null;

  static from(note: Note): NoteMetaDto {
    return {
      id: note.id,
      createdAt: note.createdAt,
      isViewed: note.isViewed,
      status: note.status,
      deliveredAt: note.deliveredAt ?? null,
      readAt: note.readAt ?? null,
    };
  }
}

export class NotesHistoryQueryDto {
  @ApiPropertyOptional({ default: 1, minimum: 1, description: 'Номер сторінки, з 1' })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100_000)
  page: number = 1;

  @ApiPropertyOptional({ default: 10, minimum: 1, maximum: 30 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(30)
  limit: number = 10;
}

export class NoteAuthorDto {
  @ApiProperty({ format: 'uuid' }) id: string;
  @ApiProperty() name: string;
  @ApiProperty() email: string;
}

/** Нотатка в історії користувача: метадані + автор + бітмапи (для прев'ю і повторної відправки). */
export class NoteHistoryItemDto extends NoteMetaDto {
  @ApiProperty({ type: NoteAuthorDto, nullable: true, description: 'null — нотатка без автора (стара або акаунт видалено)' })
  author: NoteAuthorDto | null;
  @ApiProperty() black_b64: string;
  @ApiProperty() red_b64: string;

  static override from(note: Note): NoteHistoryItemDto {
    const author = note.author ?? null;
    return {
      id: note.id,
      createdAt: note.createdAt,
      isViewed: note.isViewed,
      status: note.status,
      deliveredAt: note.deliveredAt ?? null,
      readAt: note.readAt ?? null,
      author: author ? { id: author.id, name: author.name, email: author.email } : null,
      black_b64: note.blackB64,
      red_b64: note.redB64,
    };
  }
}

export class NotesHistoryPageDto {
  @ApiProperty({ type: NoteHistoryItemDto, isArray: true }) items: NoteHistoryItemDto[];
  @ApiProperty({ description: 'Усього нотаток пристрою' }) total: number;
  @ApiProperty() page: number;
  @ApiProperty() limit: number;
  @ApiProperty({ description: 'Щонайменше 1' }) totalPages: number;
  @ApiProperty({ description: 'Є наступна сторінка' }) hasMore: boolean;
  @ApiProperty({ type: Date, nullable: true, description: 'Останній синк магніта (lastSeenAt)' })
  deviceLastSeenAt: Date | null;

  static from(page: NotesHistoryPage): NotesHistoryPageDto {
    return {
      items: page.items.map((n) => NoteHistoryItemDto.from(n)),
      total: page.total,
      page: page.page,
      limit: page.limit,
      totalPages: Math.max(1, Math.ceil(page.total / page.limit)),
      hasMore: page.page * page.limit < page.total,
      deviceLastSeenAt: page.deviceLastSeenAt,
    };
  }
}
