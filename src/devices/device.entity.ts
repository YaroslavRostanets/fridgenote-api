import { Column, Entity, PrimaryGeneratedColumn, Unique } from 'typeorm';
import { DEFAULT_LOCATION } from './device-location.js';

@Entity('devices')
@Unique('UQ_devices_hardware_id', ['hardwareId'])
@Unique('UQ_devices_pairing_code', ['pairingCode'])
@Unique('UQ_devices_device_token', ['deviceToken'])
export class Device {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_devices' })
  id: string;

  /** Унікальний ідентифікатор ESP32 (напр. eFuse MAC). */
  @Column({ name: 'hardware_id', type: 'varchar', length: 64 })
  hardwareId: string;

  @Column({ type: 'varchar', length: 64, default: 'Kitchen Magnet' })
  name: string;

  /**
   * Постійний код з QR на екрані магніта, напр. "WI-7KQ9-M2XD-4FJT" (60 біт).
   * Будь-хто, хто його знає, може додати пристрій собі (див. DeviceUser).
   */
  @Column({ name: 'pairing_code', type: 'varchar', length: 24 })
  pairingCode: string;

  /** Секрет для заголовка x-device-token (видається ESP32 при реєстрації). */
  @Column({ name: 'device_token', type: 'varchar', length: 64 })
  deviceToken: string;

  /** Параметри екрану, які прошивка надсилає при реєстрації (напр. GDEY042Z98, 400x300, bwr). */
  @Column({ name: 'display_model', type: 'varchar', length: 32, nullable: true })
  displayModel: string | null;

  @Column({ name: 'display_width', type: 'integer', nullable: true })
  displayWidth: number | null;

  @Column({ name: 'display_height', type: 'integer', nullable: true })
  displayHeight: number | null;

  @Column({ name: 'color_mode', type: 'varchar', length: 8, nullable: true })
  colorMode: string | null;

  @Column({ name: 'battery_level', type: 'integer', nullable: true })
  batteryLevel: number | null;

  /** °C */
  @Column({ type: 'double precision', nullable: true })
  temperature: number | null;

  /** % */
  @Column({ type: 'double precision', nullable: true })
  humidity: number | null;

  /** hPa */
  @Column({ type: 'double precision', nullable: true })
  pressure: number | null;

  /** Місто погоди (назва для людей; погода береться за координатами). За замовчуванням Київ. */
  @Column({ type: 'varchar', length: 120, default: DEFAULT_LOCATION.city })
  city: string;

  @Column({ type: 'double precision', default: DEFAULT_LOCATION.latitude })
  latitude: number;

  @Column({ type: 'double precision', default: DEFAULT_LOCATION.longitude })
  longitude: number;

  /** IANA, напр. Europe/Kyiv: межі днів прогнозу і зміщення часу для годинника магніта. */
  @Column({ type: 'varchar', length: 64, default: DEFAULT_LOCATION.timezone })
  timezone: string;

  @Column({ name: 'last_seen_at', type: 'timestamptz', nullable: true })
  lastSeenAt: Date | null;
}
