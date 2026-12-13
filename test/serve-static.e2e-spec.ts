// SPA-фолбек і виключення /api/* з тією самою конфігурацією, що й AppModule.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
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
