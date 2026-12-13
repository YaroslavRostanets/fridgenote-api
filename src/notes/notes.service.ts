import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { FindOptionsSelect } from 'typeorm';
import { Device } from '../devices/device.entity.js';
import { DevicesService } from '../devices/devices.service.js';
import type { User } from '../users/user.entity.js';
import { WeatherService } from '../weather/weather.service.js';
import type { CreateNoteDto, SyncDto, SyncResponseDto } from './dto/notes.dto.js';
import { Note } from './note.entity.js';

/** Скільки нотаток перемикає кнопка на магніті. */
export const RECENT_NOTES_LIMIT = 3;

/** Без важких бітмапів. */
const NOTE_META_SELECT: FindOptionsSelect<Note> = { id: true, createdAt: true, isViewed: true };
const NEWEST_FIRST = { createdAt: 'DESC', id: 'DESC' } as const;

@Injectable()
export class NotesService {
  constructor(
    @InjectRepository(Note) private readonly notes: Repository<Note>,
    @InjectRepository(Device) private readonly devices: Repository<Device>,
    private readonly devicesService: DevicesService,
    private readonly weather: WeatherService,
  ) {}

  // ---------------------------------------------------------------------------
  // ESP32: етап 1 — легкий синк телеметрії
  // ---------------------------------------------------------------------------

  /** Телеметрія + стан нотаток + готова погода (з кешу бекенду; null, якщо Open-Meteo недоступний). */
  async sync(device: Device, dto: SyncDto): Promise<SyncResponseDto> {
    const telemetry: Partial<Device> = { lastSeenAt: new Date() };
    if (dto.temperature !== undefined) telemetry.temperature = dto.temperature;
    if (dto.humidity !== undefined) telemetry.humidity = dto.humidity;
    if (dto.pressure !== undefined) telemetry.pressure = dto.pressure;
    if (dto.batteryLevel !== undefined) telemetry.batteryLevel = dto.batteryLevel;
    await this.devices.update({ id: device.id }, telemetry);

    const [latest, unreadCount, isPaired, weather] = await Promise.all([
      this.notes.findOne({ where: { deviceId: device.id }, select: { id: true }, order: NEWEST_FIRST }),
      this.notes.count({ where: { deviceId: device.id, isViewed: false } }),
      this.devicesService.isPaired(device.id),
      this.weather.forLocation(device),
    ]);
    const latestNoteId = latest?.id ?? null;

    return {
      isPaired,
      pairingCode: device.pairingCode,
      latestNoteId,
      hasNewNote: latestNoteId !== null && latestNoteId !== (dto.lastKnownNoteId ?? null),
      unreadCount,
      weather,
    };
  }

  // ---------------------------------------------------------------------------
  // ESP32: етап 2 — завантаження бітмапу (лише коли hasNewNote / перемикання)
  // ---------------------------------------------------------------------------

  async takeLatest(device: Device): Promise<Note> {
    const note = await this.notes.findOne({ where: { deviceId: device.id }, order: NEWEST_FIRST });
    if (!note) throw new NotFoundException('Device has no notes yet');
    return this.markViewed(note);
  }

  async takeById(device: Device, noteId: string): Promise<Note> {
    // Фільтр по deviceId: чужа нотатка — просто 404
    const note = await this.notes.findOneBy({ id: noteId, deviceId: device.id });
    if (!note) throw new NotFoundException('Note not found');
    return this.markViewed(note);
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
      this.notes.create({ deviceId, blackB64: dto.black_b64, redB64: dto.red_b64 }),
    );
  }

  /** Останні нотатки пристрою для історії в застосунку (будь-хто з доступом до пристрою). */
  async historyForUser(user: User, deviceId: string, limit: number): Promise<Note[]> {
    if (!(await this.devicesService.hasAccess(user, deviceId))) {
      throw new NotFoundException('Device not found');
    }
    return this.notes.find({ where: { deviceId }, order: NEWEST_FIRST, take: limit });
  }

  private async markViewed(note: Note): Promise<Note> {
    if (!note.isViewed) {
      await this.notes.update({ id: note.id }, { isViewed: true });
      note.isViewed = true;
    }
    return note;
  }
}
