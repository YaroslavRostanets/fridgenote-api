import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsNumber, IsOptional, IsUUID, Max, Min } from 'class-validator';
import { BITMAP_CHANNEL_B64_LENGTH, IsBitmapChannel } from '../bitmap.js';
import { WeatherDto } from '../../weather/dto/weather.dto.js';
import type { Note } from '../note.entity.js';
import type { NotesHistoryPage } from '../notes.service.js';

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
export class NoteHistoryItemDto {
  @ApiProperty({ format: 'uuid' }) id: string;
  @ApiProperty() createdAt: Date;
  @ApiProperty({ description: 'Магніт уже завантажив нотатку (показав на E-Ink)' }) isViewed: boolean;
  @ApiProperty({ type: NoteAuthorDto, nullable: true, description: 'null — нотатка без автора (стара або акаунт видалено)' })
  author: NoteAuthorDto | null;
  @ApiProperty() black_b64: string;
  @ApiProperty() red_b64: string;

  static from(note: Note): NoteHistoryItemDto {
    const author = note.author ?? null;
    return {
      id: note.id,
      createdAt: note.createdAt,
      isViewed: note.isViewed,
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

export class NoteBitmapDto {
  @ApiProperty({ format: 'uuid' }) id: string;
  @ApiProperty() black_b64: string;
  @ApiProperty() red_b64: string;
  @ApiProperty() createdAt: Date;

  static from(note: Note): NoteBitmapDto {
    return { id: note.id, black_b64: note.blackB64, red_b64: note.redB64, createdAt: note.createdAt };
  }
}
