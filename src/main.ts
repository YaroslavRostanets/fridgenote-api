import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.js';
import { DEVICE_TOKEN_HEADER } from './devices/device-token.guard.js';
import { startKeepAlive } from './health/keep-alive.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const config = app.get(ConfigService);

  app.setGlobalPrefix('api');

  // Нотатка: 2 x 20000 символів Base64 + JSON — із запасом
  app.useBodyParser('json', { limit: '256kb' });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.enableCors({
    origin: config
      .get<string>('CORS_ORIGINS', 'http://localhost:3000')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
    allowedHeaders: ['Content-Type', 'Authorization', DEVICE_TOKEN_HEADER],
  });

  const swaggerConfig = new DocumentBuilder()
    .setTitle('FridgeNote API')
    .setDescription('Бекенд E-Ink магніта FridgeNote (WarmInk): auth, пристрої, телеметрія, нотатки')
    .setVersion('1.0')
    .addBearerAuth()
    .addApiKey({ type: 'apiKey', in: 'header', name: DEVICE_TOKEN_HEADER }, 'device-token')
    .build();
  SwaggerModule.setup('api/docs', app, () => SwaggerModule.createDocument(app, swaggerConfig));

  app.enableShutdownHooks();

  const port = config.get<number>('PORT', 3001);
  await app.listen(port);
  new Logger('Bootstrap').log(`API: http://localhost:${port}/api  |  Swagger: http://localhost:${port}/api/docs`);

  // Render задає RENDER_EXTERNAL_URL; локально змінної немає — таймер не запускається
  const keepAlive = startKeepAlive(config.get<string>('RENDER_EXTERNAL_URL'));
  if (keepAlive) app.getHttpServer().once('close', () => clearInterval(keepAlive));
}
await bootstrap();
