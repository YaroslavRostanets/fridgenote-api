// SPA-фолбек і виключення /api/* з тією самою конфігурацією, що й AppModule.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Controller, Get, Module } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ServeStaticModule } from '@nestjs/serve-static';
import request from 'supertest';
import { buildServeStaticOptions } from '../src/config/serve-static.options.js';
import { HealthController } from '../src/health/health.controller.js';

@Controller('ping')
class PingController {
  @Get() ping() {
    return { ok: true };
  }
}

describe('Frontend static + SPA fallback', () => {
  let app: INestApplication;
  const dir = mkdtempSync(join(tmpdir(), 'fridgenote-web-'));

  beforeAll(async () => {
    writeFileSync(join(dir, 'index.html'), '<html>SPA</html>');
    writeFileSync(join(dir, 'robots.txt'), 'User-agent: *');
    writeFileSync(join(dir, 'manifest.webmanifest'), '{"name":"WarmInk"}');
    writeFileSync(join(dir, 'sw.js'), 'self.addEventListener("fetch", () => {})');
    mkdirSync(join(dir, 'icons'));
    mkdirSync(join(dir, 'login'));
    writeFileSync(join(dir, 'login', 'index.html'), '<html>SPA</html>');
    writeFileSync(join(dir, 'icons', 'icon-192.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    // NestFactory, а не Test.createTestingModule: serve-static обирає loader за HTTP-адаптером,
    // якого в testing-модулі на момент compile() ще немає (тоді вибирається NoopLoader).
    @Module({ imports: [ServeStaticModule.forRoot(...buildServeStaticOptions(dir))], controllers: [PingController, HealthController] })
    class StaticTestModule {}
    app = await NestFactory.create(StaticTestModule, { logger: false });
    app.setGlobalPrefix('api');
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('serves files from the Nuxt build', async () => {
    const res = await request(app.getHttpServer()).get('/robots.txt').expect(200);
    expect(res.text).toContain('User-agent');
  });

  it('serves PWA files directly, not the SPA fallback', async () => {
    const server = app.getHttpServer();
    const manifest = await request(server).get('/manifest.webmanifest').expect(200);
    expect(manifest.headers['content-type']).toMatch(/application\/manifest\+json/);
    expect(manifest.headers['cache-control']).toBe('no-cache');

    const sw = await request(server).get('/sw.js').expect(200);
    expect(sw.headers['content-type']).toMatch(/javascript/);
    expect(sw.headers['cache-control']).toBe('no-cache');
    expect(sw.text).toContain('addEventListener');

    const icon = await request(server).get('/icons/icon-192.png').expect(200);
    expect(icon.headers['content-type']).toBe('image/png');
  });

  it('serves prerendered route folders like /login without a 301 to /login/', async () => {
    const res = await request(app.getHttpServer()).get('/login').expect(200);
    expect(res.headers.location).toBeUndefined();
    expect(res.text).toBe('<html>SPA</html>');
  });

  it('falls back to index.html for client routes like /pair?code=...', async () => {
    const res = await request(app.getHttpServer()).get('/pair?code=WI-4829').expect(200);
    expect(res.text).toBe('<html>SPA</html>');
  });

  it('leaves /api/* to Nest', async () => {
    await request(app.getHttpServer()).get('/api/ping').expect(200, { ok: true });
    const res = await request(app.getHttpServer()).get('/api/does-not-exist').expect(404);
    expect(res.text).not.toContain('SPA');
    expect(res.body).toMatchObject({ statusCode: 404 });
    const bare = await request(app.getHttpServer()).get('/api').expect(404);
    expect(bare.text).not.toContain('SPA');
  });

  it('GET /api/health answers JSON', async () => {
    const res = await request(app.getHttpServer()).get('/api/health').expect(200);
    expect(res.body).toEqual({ status: 'ok', timestamp: expect.any(String) });
  });
});
