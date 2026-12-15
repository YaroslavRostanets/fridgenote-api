import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import type { FindOptionsSelect } from 'typeorm';
import { Device } from '../devices/device.entity.js';
import { DevicesService } from '../devices/devices.service.js';
import type { User } from '../users/user.entity.js';
import { WeatherService } from '../weather/weather.service.js';
import type { CreateNoteDto, SyncDto, SyncResponseDto, UnreadMessageDto } from './dto/notes.dto.js';
import { Note } from './note.entity.js';

export interface NotesHistoryPage {
  items: Note[];
  total: number;
  page: number;
  limit: number;
  deviceLastSeenAt: Date | null;
}

/** Скільки останніх нотаток віддає GET /devices/notes/recent. */
export const RECENT_NOTES_LIMIT = 3;

/** Скільки непрочитаних віддає один синк (~40 КБ кожна); решта — після підтвердження прочитання. */
export const UNREAD_MESSAGES_LIMIT = 10;

/** Без важких бітмапів. */
const NOTE_META_SELECT: FindOptionsSelect<Note> = {
  id: true,
  createdAt: true,
  isViewed: true,
  deliveredAt: true,
  readAt: true,
};
const NEWEST_FIRST = { createdAt: 'DESC', id: 'DESC' } as const;
const OLDEST_FIRST = { createdAt: 'ASC', id: 'ASC' } as const;

@Injectable()
export class NotesService {
  constructor(
    @InjectRepository(Note) private readonly notes: Repository<Note>,
    @InjectRepository(Device) private readonly devices: Repository<Device>,
    private readonly devicesService: DevicesService,
    private readonly weather: WeatherService,
  ) {}

  // ---------------------------------------------------------------------------
  // ESP32: синк телеметрії + черга непрочитаних
  // ---------------------------------------------------------------------------

  /** Телеметрія + непрочитані нотатки + готова погода (з кешу бекенду; null, якщо Open-Meteo недоступний). */
  async sync(device: Device, dto: SyncDto): Promise<SyncResponseDto> {
    const telemetry: Partial<Device> = { lastSeenAt: new Date() };
    if (dto.temperature !== undefined) telemetry.temperature = dto.temperature;
    if (dto.humidity !== undefined) telemetry.humidity = dto.humidity;
    if (dto.pressure !== undefined) telemetry.pressure = dto.pressure;
    if (dto.batteryLevel !== undefined) telemetry.batteryLevel = dto.batteryLevel;
    await this.devices.update({ id: device.id }, telemetry);

    const [unreadCount, isPaired, weather] = await Promise.all([
      this.notes.count({ where: { deviceId: device.id, readAt: IsNull() } }),
      this.devicesService.isPaired(device.id),
      this.weather.forLocation(device),
    ]);
    // Без власників магніт показує QR і опитує синк кожні 18 с — нотатки йому поки не потрібні
    const unreadMessages = isPaired && unreadCount > 0 ? await this.deliverUnread(device, dto.cachedIds ?? []) : [];

    return {
      isPaired,
      pairingCode: device.pairingCode,
      unreadCount,
      weather,
      location: {
        city: device.city,
        latitude: device.latitude,
        longitude: device.longitude,
        timezone: device.timezone,
      },
      serverTime: Math.floor(Date.now() / 1000),
      unreadMessages,
    };
  }

  /**
   * Магніт підтверджує, що нотатки прогорнули кнопкою. Чужі й уже видалені id пропускаємо без помилки:
   * інакше магніт не зміг би очистити свій список і повторював би запит вічно. Повтор не змінює readAt.
   */
  async markRead(device: Device, messageIds: string[]): Promise<number> {
    const result = await this.notes.update(
      { id: In(messageIds), deviceId: device.id, readAt: IsNull() },
      { readAt: () => 'NOW()', deliveredAt: () => 'COALESCE("delivered_at", NOW())', isViewed: true },
    );
    return result.affected ?? 0;
  }

  // ---------------------------------------------------------------------------
  // ESP32: окремі нотатки (остання / недавні / за id); прочитаними їх не позначає
  // ---------------------------------------------------------------------------

  async takeLatest(device: Device): Promise<Note> {
    const note = await this.notes.findOne({ where: { deviceId: device.id }, order: NEWEST_FIRST });
    if (!note) throw new NotFoundException('Device has no notes yet');
    return this.markDelivered(note);
  }

  async takeById(device: Device, noteId: string): Promise<Note> {
    // Фільтр по deviceId: чужа нотатка — просто 404
    const note = await this.notes.findOneBy({ id: noteId, deviceId: device.id });
    if (!note) throw new NotFoundException('Note not found');
    return this.markDelivered(note);
  }

  recent(device: Device): Promise<Note[]> {
    return this.notes.find({
      where: { deviceId: device.id },
      select: NOTE_META_SELECT,
      order: NEWEST_FIRST,
      take: RECENT_NOTES_LIMIT,
    });
  }

  // ---------------------------------------------------------------------------
  // Користувач (JWT)
  // ---------------------------------------------------------------------------

  async createForUser(user: User, deviceId: string, dto: CreateNoteDto): Promise<Note> {
    // Будь-хто, хто додав пристрій собі, може надсилати на нього нотатки
    if (!(await this.devicesService.hasAccess(user, deviceId))) {
      throw new NotFoundException('Device not found');
    }

    return this.notes.save(
      this.notes.create({ deviceId, authorId: user.id, blackB64: dto.black_b64, redB64: dto.red_b64 }),
    );
  }

  /**
   * Сторінка історії нотаток пристрою (нові спочатку) з автором і часом останнього синку магніта.
   * Доступ — будь-хто, хто додав пристрій (device_users); інакше 404.
   */
  async historyForUser(user: User, deviceId: string, page: number, limit: number): Promise<NotesHistoryPage> {
    const device = await this.devicesService.getForUser(user, deviceId);
    const [items, total] = await this.notes.findAndCount({
      where: { deviceId },
      relations: { author: true },
      order: NEWEST_FIRST,
      skip: (page - 1) * limit,
      take: limit,
    });
    return { items, total, page, limit, deviceLastSeenAt: device.lastSeenAt };
  }

  /**
   * Найстаріші непрочитані; тим, що їдуть на магніт уперше, ставить deliveredAt.
   * Бітмапи (~40 КБ на нотатку) читаємо з БД і віддаємо лише для тих, яких магніт ще не має.
   */
  private async deliverUnread(device: Device, cachedIds: string[]): Promise<UnreadMessageDto[]> {
    const unread = await this.notes.find({
      where: { deviceId: device.id, readAt: IsNull() },
      select: NOTE_META_SELECT,
      order: OLDEST_FIRST,
      take: UNREAD_MESSAGES_LIMIT,
    });
    const cached = new Set(cachedIds.map((id) => id.toLowerCase()));
    const missingIds = unread.filter((n) => !cached.has(n.id)).map((n) => n.id);
    const bitmaps = new Map<string, Note>();
    if (missingIds.length > 0) {
      const notes = await this.notes.find({
        where: { id: In(missingIds) },
        select: { id: true, blackB64: true, redB64: true },
      });
      for (const note of notes) bitmaps.set(note.id, note);
    }

    const messages: UnreadMessageDto[] = [];
    for (const { id, createdAt } of unread) {
      const bitmap = bitmaps.get(id);
      if (cached.has(id)) messages.push({ id, createdAt, cached: true });
      else if (bitmap) messages.push({ id, createdAt, black_b64: bitmap.blackB64, red_b64: bitmap.redB64 });
      // інакше нотатку видалили між двома запитами (reset-pairing)
    }
    await this.setDelivered(unread.filter((n) => !n.deliveredAt).map((n) => n.id));
    return messages;
  }

  private async markDelivered(note: Note): Promise<Note> {
    if (!note.deliveredAt) await this.setDelivered([note.id]);
    return note;
  }

  private async setDelivered(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    await this.notes.update({ id: In(ids), deliveredAt: IsNull() }, { deliveredAt: () => 'NOW()', isViewed: true });
  }
}
