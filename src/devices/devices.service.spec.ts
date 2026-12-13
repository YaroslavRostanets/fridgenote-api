import type { DataSource, Repository } from 'typeorm';
import type { DeviceUser } from './device-user.entity.js';
import type { Device } from './device.entity.js';
import { DevicesService } from './devices.service.js';

function existingDevice(overrides: Partial<Device> = {}): Device {
  return {
    id: '7d1f3c56-4e0b-4f1a-9a52-0b9c2b0f8d11',
    hardwareId: 'AA:BB:CC:DD:EE:FF',
    name: 'Kitchen Magnet',
    pairingCode: 'WI-7KQ9-M2XD-4FJT',
    deviceToken: 'a'.repeat(64),
    displayModel: null,
    displayWidth: null,
    displayHeight: null,
    colorMode: null,
    batteryLevel: null,
    temperature: null,
    humidity: null,
    pressure: null,
    city: 'Київ',
    latitude: 50.4501,
    longitude: 30.5234,
    timezone: 'Europe/Kyiv',
    lastSeenAt: null,
    ...overrides,
  };
}

function setup(device: Device | null, paired = false) {
  const devices = {
    findOneBy: vi.fn().mockResolvedValue(device),
    update: vi.fn().mockResolvedValue({ affected: 1 }),
    create: vi.fn((data: Partial<Device>) => ({ id: 'new-id', ...data })),
    save: vi.fn(async (data: Device) => data),
  };
  const deviceUsers = { existsBy: vi.fn().mockResolvedValue(paired) };
  const service = new DevicesService(
    devices as unknown as Repository<Device>,
    deviceUsers as unknown as Repository<DeviceUser>,
    {} as DataSource,
  );
  return { service, devices };
}

const DISPLAY = { model: 'GDEY042Z98', width: 400, height: 300, colorMode: 'bwr' as const };

describe('DevicesService.register', () => {
  it('stores screen parameters on a new device', async () => {
    const { service, devices } = setup(null);

    const result = await service.register('AA:BB:CC:DD:EE:FF', DISPLAY);

    expect(devices.create).toHaveBeenCalledWith(
      expect.objectContaining({ displayModel: 'GDEY042Z98', displayWidth: 400, displayHeight: 300, colorMode: 'bwr' }),
    );
    expect(result).toEqual({ deviceToken: expect.any(String), isPaired: false, pairingCode: expect.any(String) });
  });

  it('returns the same token and code for a known device and updates only changed screen fields', async () => {
    const device = existingDevice({ displayModel: 'GDEY042Z98', displayWidth: 400 });
    const { service, devices } = setup(device, true);

    const result = await service.register(device.hardwareId, DISPLAY);

    expect(devices.update).toHaveBeenCalledWith({ id: device.id }, { displayHeight: 300, colorMode: 'bwr' });
    expect(devices.save).not.toHaveBeenCalled();
    expect(result).toEqual({ deviceToken: device.deviceToken, isPaired: true, pairingCode: device.pairingCode });
  });

  it('does not write when the screen parameters are unchanged or absent', async () => {
    const device = existingDevice({ displayModel: 'GDEY042Z98', displayWidth: 400, displayHeight: 300, colorMode: 'bwr' });
    const { service, devices } = setup(device);

    await service.register(device.hardwareId, DISPLAY);
    await service.register(device.hardwareId);

    expect(devices.update).not.toHaveBeenCalled();
  });
});
