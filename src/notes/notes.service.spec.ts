import type { Repository } from 'typeorm';
import type { Device } from '../devices/device.entity.js';
import type { DevicesService } from '../devices/devices.service.js';
import type { WeatherService } from '../weather/weather.service.js';
import { NoteHistoryItemDto } from './dto/notes.dto.js';
import { Note } from './note.entity.js';
import { NotesService } from './notes.service.js';

const LOCATION = { city: 'Львів', latitude: 49.8383, longitude: 24.0232, timezone: 'Europe/Kyiv' };
const DEVICE = { id: 'device-1', pairingCode: 'WI-7KQ9-M2XD-4FJT', ...LOCATION } as Device;
const note = (id: string, fields: Partial<Note> = {}): Note =>
  Object.assign(new Note(), { id, createdAt: new Date(0), blackB64: 'b', redB64: 'r', deliveredAt: null, readAt: null }, fields);

function setup(unread: Note[], isPaired = true) {
  const notes = {
    count: vi.fn(async () => unread.length),
    find: vi.fn(async () => unread),
    update: vi.fn(async () => ({ affected: 1 })),
  };
  const service = new NotesService(
    notes as unknown as Repository<Note>,
    { update: vi.fn() } as unknown as Repository<Device>,
    { isPaired: async () => isPaired } as unknown as DevicesService,
    { forLocation: async () => null } as unknown as WeatherService,
  );
  return { service, notes };
}

describe('NotesService unread queue', () => {
  it('returns bitmaps and stamps only notes delivered for the first time', async () => {
    const { service, notes } = setup([note('a', { deliveredAt: new Date(1) }), note('b')]);
    const res = await service.sync(DEVICE, {});
    expect(res.unreadMessages).toEqual([
      { id: 'a', createdAt: new Date(0), black_b64: 'b', red_b64: 'r' },
      { id: 'b', createdAt: new Date(0), black_b64: 'b', red_b64: 'r' },
    ]);
    expect(notes.find).toHaveBeenCalledWith(expect.objectContaining({ take: 10, order: { createdAt: 'ASC', id: 'ASC' } }));
    expect(notes.update).toHaveBeenCalledTimes(1);
    expect(notes.update).toHaveBeenCalledWith(
      expect.objectContaining({ id: expect.objectContaining({ value: ['b'] }) }),
      expect.objectContaining({ isViewed: true }),
    );
  });

  it('omits bitmaps the magnet already has, but still stamps them as delivered', async () => {
    const { service, notes } = setup([note('a'), note('b')]);
    notes.find.mockResolvedValueOnce([note('a'), note('b')]).mockResolvedValueOnce([note('b')]);
    const res = await service.sync(DEVICE, { cachedIds: ['a', 'unknown'] });
    expect(res.unreadMessages).toEqual([
      { id: 'a', createdAt: new Date(0), cached: true },
      { id: 'b', createdAt: new Date(0), black_b64: 'b', red_b64: 'r' },
    ]);
    expect(notes.find).toHaveBeenLastCalledWith(
      expect.objectContaining({ where: { id: expect.objectContaining({ value: ['b'] }) } }),
    );
    expect(notes.update).toHaveBeenCalledWith(
      expect.objectContaining({ id: expect.objectContaining({ value: ['a', 'b'] }) }),
      expect.any(Object),
    );
  });

  it('gives the magnet its clock and weather location', async () => {
    const res = await setup([]).service.sync(DEVICE, {});
    expect(res.location).toEqual(LOCATION);
    expect(Math.abs(res.serverTime - Date.now() / 1000)).toBeLessThan(5);
  });

  it('does not deliver notes while nobody has paired the device', async () => {
    const { service, notes } = setup([note('a')], false);
    expect(await service.sync(DEVICE, {})).toMatchObject({ isPaired: false, unreadCount: 1, unreadMessages: [] });
    expect(notes.update).not.toHaveBeenCalled();
  });

  it('limits read receipts to the notes of the calling device', async () => {
    const { service, notes } = setup([]);
    expect(await service.markRead(DEVICE, ['a'])).toBe(1);
    expect(notes.update).toHaveBeenCalledWith(expect.objectContaining({ deviceId: DEVICE.id }), expect.any(Object));
  });

  it('derives the history status from the timestamps', () => {
    const at = new Date(1);
    const status = (fields: Partial<Note>) => NoteHistoryItemDto.from(note('a', fields)).status;
    expect(status({})).toBe('pending');
    expect(status({ deliveredAt: at })).toBe('delivered');
    expect(status({ deliveredAt: at, readAt: at })).toBe('read');
  });
});
