// HTTP-шар без БД: справжні контролери, ValidationPipe, маршрутизація і Swagger;
// сервіси та guard'и підмінені.
import { UnauthorizedException, ValidationPipe } from '@nestjs/common';
import type { ExecutionContext, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import request from 'supertest';
import { AuthController } from '../src/auth/auth.controller.js';
import { AuthService } from '../src/auth/auth.service.js';
import { JwtAuthGuard } from '../src/auth/jwt-auth.guard.js';
import { DeviceTokenGuard } from '../src/devices/device-token.guard.js';
import { DevicesController } from '../src/devices/devices.controller.js';
import { DevicesService } from '../src/devices/devices.service.js';
import { DeviceMessagesController, DeviceSyncController } from '../src/notes/device-sync.controller.js';
import { NotesService } from '../src/notes/notes.service.js';
import { UserNotesController } from '../src/notes/user-notes.controller.js';

const USER = { id: '6f1f7a7e-8a43-4c1e-9d3b-0c2b7f1d2a11', email: 'a@b.c', name: 'A', avatarUrl: null, createdAt: new Date() };
const DEVICE = {
  id: '0b8f4a52-1c0e-4b8e-a0b5-6f2f9a2b7c33',
  hardwareId: 'A1B2C3',
  name: 'Kitchen Magnet',
  pairingCode: 'WI-7KQ9-M2XD-4FJT',
  deviceToken: 'f'.repeat(64),
  batteryLevel: 80,
  temperature: 22.4,
  humidity: 48,
  pressure: 1018,
  city: 'Київ',
  latitude: 50.4501,
  longitude: 30.5234,
  timezone: 'Europe/Kyiv',
  lastSeenAt: new Date(),
};
const NOTE = {
  id: '3c9d2e61-5b7a-4f0e-8c1d-2a6b9e4f7d55',
  createdAt: new Date(),
  isViewed: false,
  status: 'pending',
  deliveredAt: null,
  readAt: null,
  blackB64: 'b',
  redB64: 'r',
};
const b64 = (bytes: number) => Buffer.alloc(bytes, 0x0f).toString('base64');

describe('FridgeNote API (HTTP layer)', () => {
  let app: INestApplication;
  const devices = {
    register: vi.fn(async () => ({ deviceToken: DEVICE.deviceToken, isPaired: false, pairingCode: DEVICE.pairingCode })),
    resetPairing: vi.fn(async () => ({ isPaired: false, pairingCode: 'WI-0000-1111-2222' })),
    addByCode: vi.fn(async () => DEVICE),
    removeFromUser: vi.fn(async () => undefined),
    listForUser: vi.fn(async () => [DEVICE]),
    getForUser: vi.fn(async () => DEVICE),
    updateForUser: vi.fn(async () => DEVICE),
  };
  const notes = {
    sync: vi.fn(async () => ({ isPaired: true, unreadCount: 1, unreadMessages: [] })),
    markRead: vi.fn(async () => 1),
    takeLatest: vi.fn(async () => NOTE),
    takeById: vi.fn(async () => NOTE),
    recent: vi.fn(async () => [NOTE]),
    createForUser: vi.fn(async () => NOTE),
    historyForUser: vi.fn(async (_u: unknown, _d: string, page: number, limit: number) => ({
      items: [{ ...NOTE, author: USER }], total: 12, page, limit, deviceLastSeenAt: DEVICE.lastSeenAt,
    })),
  };
  const auth = {
    loginWithGoogle: vi.fn(),
    loginWithGoogleRedirect: vi.fn(async () => ({ accessToken: 'jwt.token', nonce: 'n0nce' })),
  };
  const withUser = { canActivate: (ctx: ExecutionContext) => ((ctx.switchToHttp().getRequest().user = USER), true) };
  const withDevice = { canActivate: (ctx: ExecutionContext) => ((ctx.switchToHttp().getRequest().device = DEVICE), true) };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [AuthController, DevicesController, DeviceSyncController, DeviceMessagesController, UserNotesController],
      providers: [
        { provide: AuthService, useValue: auth },
        { provide: DevicesService, useValue: devices },
        { provide: NotesService, useValue: notes },
      ],
    })
      .overrideGuard(JwtAuthGuard).useValue(withUser)
      .overrideGuard(DeviceTokenGuard).useValue(withDevice)
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
  });

  afterAll(() => app.close());
  beforeEach(() => vi.clearAllMocks());

  it('POST /api/auth/google/redirect turns the Google form into a 303 to /login#token', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/google/redirect')
      .type('form')
      .set('Cookie', 'g_csrf_token=abc')
      .send({ credential: 'google-id-token', g_csrf_token: 'abc', select_by: 'btn' })
      .expect(303);
    expect(res.headers.location).toBe('/login#token=jwt.token&nonce=n0nce');
    expect(auth.loginWithGoogleRedirect).toHaveBeenCalledWith('google-id-token');
  });

  it('POST /api/auth/google/redirect reports errors on the login page, never as JSON', async () => {
    const mismatch = await request(app.getHttpServer())
      .post('/api/auth/google/redirect')
      .type('form')
      .set('Cookie', 'g_csrf_token=abc')
      .send({ credential: 'google-id-token', g_csrf_token: 'other' })
      .expect(303);
    expect(mismatch.headers.location).toMatch(/^\/login#error=/);
    expect(auth.loginWithGoogleRedirect).not.toHaveBeenCalled();

    auth.loginWithGoogleRedirect.mockRejectedValueOnce(new UnauthorizedException('Invalid Google token'));
    const rejected = await request(app.getHttpServer())
      .post('/api/auth/google/redirect')
      .type('form')
      .send({ credential: 'bad' })
      .expect(303);
    expect(new URLSearchParams(rejected.headers.location.split('#')[1]).get('error')).toContain('Invalid Google token');
  });

  it('POST /api/devices/register validates hardwareId', async () => {
    await request(app.getHttpServer()).post('/api/devices/register').send({}).expect(400);
    const res = await request(app.getHttpServer()).post('/api/devices/register').send({ hardwareId: 'A1B2C3' }).expect(200);
    expect(res.body).toEqual({ deviceToken: DEVICE.deviceToken, isPaired: false, pairingCode: DEVICE.pairingCode });
  });

  it('POST /api/devices/pair normalizes the QR code and hides deviceToken', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/devices/pair')
      .send({ pairingCode: 'wi 7kq9 m2xd 4fjt', name: ' Fridge ' })
      .expect(200);
    expect(devices.addByCode).toHaveBeenCalledWith(USER, expect.objectContaining({ pairingCode: 'WI-7KQ9-M2XD-4FJT', name: 'Fridge' }));
    expect(res.body).toMatchObject({ isOnline: true, pairingCode: DEVICE.pairingCode });
    expect(res.body).not.toHaveProperty('deviceToken');
    await request(app.getHttpServer()).post('/api/devices/pair').send({ pairingCode: 'WI-4829' }).expect(400);
  });

  it('POST /api/devices/pair accepts a whole weather location and rejects a partial one', async () => {
    const lviv = { city: 'Львів', latitude: 49.8383, longitude: 24.0232, timezone: 'Europe/Kyiv' };
    await request(app.getHttpServer())
      .post('/api/devices/pair')
      .send({ pairingCode: DEVICE.pairingCode, ...lviv })
      .expect(200);
    expect(devices.addByCode).toHaveBeenCalledWith(USER, expect.objectContaining(lviv));

    await request(app.getHttpServer())
      .post('/api/devices/pair')
      .send({ pairingCode: DEVICE.pairingCode, latitude: 49.8 })
      .expect(400);
  });

  it('PATCH /api/devices/:id validates the location', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/devices/${DEVICE.id}`)
      .send({ city: 'Київ', latitude: 50.45, longitude: 30.52, timezone: 'Europe/Kyiv' })
      .expect(200);
    expect(res.body).toMatchObject({ city: 'Київ', timezone: 'Europe/Kyiv' });
    expect(res.body).not.toHaveProperty('deviceToken');

    const bad = [
      { city: 'X', latitude: 91, longitude: 0, timezone: 'UTC' },
      { city: 'X', latitude: 0, longitude: 0, timezone: 'Mars/Olympus' },
      { city: 'X', latitude: null, longitude: 0, timezone: 'UTC' },
    ];
    for (const body of bad) {
      await request(app.getHttpServer()).patch(`/api/devices/${DEVICE.id}`).send(body).expect(400);
    }
    expect(devices.updateForUser).toHaveBeenCalledTimes(1);
  });

  it('DELETE /api/devices/:id removes the device from my account only', async () => {
    await request(app.getHttpServer()).delete(`/api/devices/${DEVICE.id}`).expect(204);
    expect(devices.removeFromUser).toHaveBeenCalledWith(USER, DEVICE.id);
  });

  it('GET /api/devices/notes/recent is not captured by notes/:noteId', async () => {
    const res = await request(app.getHttpServer()).get('/api/devices/notes/recent').expect(200);
    expect(notes.recent).toHaveBeenCalled();
    expect(notes.takeById).not.toHaveBeenCalled();
    expect(res.body).toEqual([{ id: NOTE.id, createdAt: NOTE.createdAt.toISOString(), isViewed: false, status: 'pending', deliveredAt: null, readAt: null }]);
  });

  it('GET /api/devices/notes/latest returns snake_case bitmaps', async () => {
    const res = await request(app.getHttpServer()).get('/api/devices/notes/latest').expect(200);
    expect(res.body).toMatchObject({ id: NOTE.id, black_b64: 'b', red_b64: 'r' });
  });

  it('GET /api/devices/notes/:noteId requires a UUID', async () => {
    await request(app.getHttpServer()).get('/api/devices/notes/not-a-uuid').expect(400);
    await request(app.getHttpServer()).get(`/api/devices/notes/${NOTE.id}`).expect(200);
    expect(notes.takeById).toHaveBeenCalledWith(DEVICE, NOTE.id);
  });

  it('POST /api/devices/sync accepts telemetry and rejects unknown fields', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/devices/sync')
      .send({ temperature: 22.4, humidity: 48, pressure: 1018, batteryLevel: 87 })
      .expect(200);
    expect(res.body).toEqual({ isPaired: true, unreadCount: 1, unreadMessages: [] });
    await request(app.getHttpServer()).post('/api/devices/sync').send({ batteryLevel: 150 }).expect(400);
    await request(app.getHttpServer()).post('/api/devices/sync').send({ cachedIds: [NOTE.id] }).expect(200);
    expect(notes.sync).toHaveBeenLastCalledWith(DEVICE, { cachedIds: [NOTE.id] });
    await request(app.getHttpServer()).post('/api/devices/sync').send({ cachedIds: ['nope'] }).expect(400);
    await request(app.getHttpServer()).post('/api/devices/sync').send({ foo: 1 }).expect(400);
  });

  it('POST /api/device/messages/read acknowledges a list of UUIDs for the calling device', async () => {
    const url = '/api/device/messages/read';
    const res = await request(app.getHttpServer()).post(url).send({ messageIds: [NOTE.id] }).expect(200);
    expect(res.body).toEqual({ updated: 1 });
    expect(notes.markRead).toHaveBeenCalledWith(DEVICE, [NOTE.id]);
    for (const body of [{}, { messageIds: [] }, { messageIds: ['nope'] }, { messageIds: NOTE.id }]) {
      await request(app.getHttpServer()).post(url).send(body).expect(400);
    }
    expect(notes.markRead).toHaveBeenCalledTimes(1);
  });

  it('POST /api/devices/:id/notes requires exactly 15000 bytes per channel', async () => {
    const url = `/api/devices/${DEVICE.id}/notes`;
    await request(app.getHttpServer()).post(url).send({ black_b64: b64(15000), red_b64: b64(15000) }).expect(201);
    expect(notes.createForUser).toHaveBeenCalledWith(USER, DEVICE.id, expect.any(Object));
    await request(app.getHttpServer()).post(url).send({ black_b64: b64(14999), red_b64: b64(15000) }).expect(400);
    await request(app.getHttpServer()).post(url).send({ black_b64: b64(15000) }).expect(400);
  });

  it('GET /api/devices/:id/notes returns a page of history with author and bounded paging', async () => {
    const res = await request(app.getHttpServer()).get(`/api/devices/${DEVICE.id}/notes?page=2&limit=5`).expect(200);
    expect(notes.historyForUser).toHaveBeenCalledWith(USER, DEVICE.id, 2, 5);
    expect(res.body).toMatchObject({ total: 12, page: 2, limit: 5, totalPages: 3, hasMore: true });
    expect(res.body.deviceLastSeenAt).toEqual(expect.any(String));
    expect(res.body.items[0]).toEqual({
      id: NOTE.id,
      createdAt: expect.any(String),
      isViewed: false,
      status: 'pending',
      deliveredAt: null,
      readAt: null,
      author: { id: USER.id, name: 'A', email: 'a@b.c' },
      black_b64: 'b',
      red_b64: 'r',
    });
    const last = await request(app.getHttpServer()).get(`/api/devices/${DEVICE.id}/notes?page=3&limit=5`).expect(200);
    expect(last.body.hasMore).toBe(false);
    await request(app.getHttpServer()).get(`/api/devices/${DEVICE.id}/notes`).expect(200);
    expect(notes.historyForUser).toHaveBeenLastCalledWith(USER, DEVICE.id, 1, 10);
    await request(app.getHttpServer()).get(`/api/devices/${DEVICE.id}/notes?limit=100`).expect(400);
    await request(app.getHttpServer()).get(`/api/devices/${DEVICE.id}/notes?page=0`).expect(400);
    // маршрути пристрою не перехоплюються
    await request(app.getHttpServer()).get('/api/devices/notes/latest').expect(200);
    expect(notes.takeLatest).toHaveBeenCalled();
  });

  it('GET /api/devices/:id returns the device view', async () => {
    const res = await request(app.getHttpServer()).get(`/api/devices/${DEVICE.id}`).expect(200);
    expect(res.body).toMatchObject({ id: DEVICE.id, name: 'Kitchen Magnet', pressure: 1018, isOnline: true });
  });

  it('builds the Swagger document with every route', () => {
    const doc = SwaggerModule.createDocument(app, new DocumentBuilder().build());
    expect(Object.keys(doc.paths).sort()).toEqual([
      '/api/auth/google',
      '/api/auth/google/redirect',
      '/api/auth/me',
      '/api/device/messages/read',
      '/api/devices',
      '/api/devices/notes/latest',
      '/api/devices/notes/recent',
      '/api/devices/notes/{noteId}',
      '/api/devices/pair',
      '/api/devices/register',
      '/api/devices/reset-pairing',
      '/api/devices/sync',
      '/api/devices/{id}',
      '/api/devices/{id}/notes',
    ]);
  });
});
