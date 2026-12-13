import { Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { isUniqueViolation } from '../common/db-errors.js';
import { Note } from '../notes/note.entity.js';
import type { User } from '../users/user.entity.js';
import { generateDeviceToken, generatePairingCode } from './device-codes.js';
import { DeviceUser } from './device-user.entity.js';
import { Device } from './device.entity.js';
import {
  type DeviceSettingsDto,
  type DisplayInfo,
  type PairDeviceDto,
  type RegisterDeviceResponseDto,
  type ResetPairingResponseDto,
  settingsColumns,
  type UpdateDeviceDto,
} from './dto/devices.dto.js';

/** Колізія 60-бітних кодів практично неможлива, але unique-обмеження все одно перевіряємо. */
const MAX_CODE_ATTEMPTS = 5;

/** DisplayInfo -> колонки Device; відсутні поля не чіпаємо. */
function displayColumns(display: DisplayInfo): Partial<Device> {
  const columns: Partial<Device> = {};
  if (display.model !== undefined) columns.displayModel = display.model;
  if (display.width !== undefined) columns.displayWidth = display.width;
  if (display.height !== undefined) columns.displayHeight = display.height;
  if (display.colorMode !== undefined) columns.colorMode = display.colorMode;
  return columns;
}

@Injectable()
export class DevicesService {
  constructor(
    @InjectRepository(Device) private readonly devices: Repository<Device>,
    @InjectRepository(DeviceUser) private readonly deviceUsers: Repository<DeviceUser>,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  // ---------------------------------------------------------------------------
  // ESP32
  // ---------------------------------------------------------------------------

  /** Ідемпотентна реєстрація: новий пристрій створюється, існуючий повертає свої дані. */
  async register(hardwareId: string, display: DisplayInfo = {}): Promise<RegisterDeviceResponseDto> {
    const existing = await this.devices.findOneBy({ hardwareId });
    if (existing) return this.toRegisterResponse(await this.updateDisplay(existing, display));

    for (let attempt = 0; attempt < MAX_CODE_ATTEMPTS; attempt++) {
      try {
        const created = await this.devices.save(
          this.devices.create({
            hardwareId,
            deviceToken: generateDeviceToken(),
            pairingCode: generatePairingCode(),
            ...displayColumns(display),
          }),
        );
        return this.toRegisterResponse(created);
      } catch (error) {
        if (isUniqueViolation(error, 'UQ_devices_hardware_id')) {
          // Паралельний запит з того ж пристрою встиг першим
          const raced = await this.devices.findOneByOrFail({ hardwareId });
          return this.toRegisterResponse(await this.updateDisplay(raced, display));
        }
        if (isUniqueViolation(error, 'UQ_devices_pairing_code') || isUniqueViolation(error, 'UQ_devices_device_token')) {
          continue;
        }
        throw error;
      }
    }
    throw new ServiceUnavailableException('Could not allocate a unique pairing code, retry later');
  }

  /**
   * Повне скидання (напр. перед передачею магніта іншим людям): прибирає всі акаунти,
   * видаляє нотатки і видає новий pairingCode — старий QR більше не працює.
   */
  async resetPairing(device: Device): Promise<ResetPairingResponseDto> {
    for (let attempt = 0; attempt < MAX_CODE_ATTEMPTS; attempt++) {
      const pairingCode = generatePairingCode();
      try {
        await this.dataSource.transaction(async (manager) => {
          await manager.getRepository(Note).delete({ deviceId: device.id });
          await manager.getRepository(DeviceUser).delete({ deviceId: device.id });
          await manager.getRepository(Device).update({ id: device.id }, { pairingCode });
        });
        return { isPaired: false, pairingCode };
      } catch (error) {
        if (isUniqueViolation(error, 'UQ_devices_pairing_code')) continue; // транзакція відкочена
        throw error;
      }
    }
    throw new ServiceUnavailableException('Could not allocate a unique pairing code, retry later');
  }

  async isPaired(deviceId: string): Promise<boolean> {
    return this.deviceUsers.existsBy({ deviceId });
  }

  // ---------------------------------------------------------------------------
  // Користувач (JWT)
  // ---------------------------------------------------------------------------

  /**
   * Додає пристрій за кодом з QR у акаунт користувача. Повторне додавання — без помилки.
   * Назва й місто погоди (якщо передані) змінюються для всіх; без міста лишається поточне (дефолт — Київ).
   */
  async addByCode(user: User, dto: PairDeviceDto): Promise<Device> {
    const device = await this.devices.findOneBy({ pairingCode: dto.pairingCode });
    if (!device) throw new NotFoundException('Pairing code not found');

    // INSERT ... ON CONFLICT DO NOTHING
    await this.deviceUsers
      .createQueryBuilder()
      .insert()
      .values({ deviceId: device.id, userId: user.id })
      .orIgnore()
      .execute();

    return this.applySettings(device, dto);
  }

  /** Назва / місто погоди в налаштуваннях пристрою (будь-хто, хто його додав). */
  async updateForUser(user: User, id: string, dto: UpdateDeviceDto): Promise<Device> {
    return this.applySettings(await this.getForUser(user, id), dto);
  }

  /** Прибирає пристрій зі свого акаунту; інших людей це не зачіпає. */
  async removeFromUser(user: User, deviceId: string): Promise<void> {
    const result = await this.deviceUsers.delete({ deviceId, userId: user.id });
    if (!result.affected) throw new NotFoundException('Device not found');
  }

  listForUser(user: User): Promise<Device[]> {
    return this.devices
      .createQueryBuilder('device')
      .innerJoin(DeviceUser, 'du', 'du.device_id = device.id AND du.user_id = :userId', { userId: user.id })
      .orderBy('device.name', 'ASC')
      .addOrderBy('device.id', 'ASC')
      .getMany();
  }

  /** Пристрій, доданий користувачем; інакше — 404. */
  async getForUser(user: User, id: string): Promise<Device> {
    const device = await this.devices
      .createQueryBuilder('device')
      .innerJoin(DeviceUser, 'du', 'du.device_id = device.id AND du.user_id = :userId', { userId: user.id })
      .where('device.id = :id', { id })
      .getOne();
    if (!device) throw new NotFoundException('Device not found');
    return device;
  }

  /** Для перевірки доступу без завантаження пристрою. */
  hasAccess(user: User, deviceId: string): Promise<boolean> {
    return this.deviceUsers.existsBy({ deviceId, userId: user.id });
  }

  /** Оновлює лише передані й змінені параметри екрану (напр. після прошивки з іншою панеллю). */
  private updateDisplay(device: Device, display: DisplayInfo): Promise<Device> {
    return this.updateChanged(device, displayColumns(display));
  }

  private applySettings(device: Device, dto: DeviceSettingsDto): Promise<Device> {
    return this.updateChanged(device, settingsColumns(dto));
  }

  /** UPDATE лише колонок, які справді змінилися; device оновлюється на місці. */
  private async updateChanged(device: Device, columns: Partial<Device>): Promise<Device> {
    const changes = Object.fromEntries(
      Object.entries(columns).filter(([key, value]) => device[key as keyof Device] !== value),
    ) as Partial<Device>;
    if (Object.keys(changes).length > 0) {
      await this.devices.update({ id: device.id }, changes);
      Object.assign(device, changes);
    }
    return device;
  }

  private async toRegisterResponse(device: Device): Promise<RegisterDeviceResponseDto> {
    return {
      deviceToken: device.deviceToken,
      isPaired: await this.isPaired(device.id),
      pairingCode: device.pairingCode,
    };
  }
}
