import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Logger, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ServeStaticModule } from '@nestjs/serve-static';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from './auth/auth.module.js';
import { validateEnv } from './config/env.validation.js';
import { buildServeStaticOptions } from './config/serve-static.options.js';
import { buildDataSourceOptions } from './database/typeorm.options.js';
import { DevicesModule } from './devices/devices.module.js';
import { HealthModule } from './health/health.module.js';
import { NotesModule } from './notes/notes.module.js';
import { UsersModule } from './users/users.module.js';

/** Корінь fridgenote-api (dist/app.module.js -> ..). */
const PROJECT_ROOT = resolve(import.meta.dirname, '..');

@Module({
  imports: [
    // .env з кореня fridgenote-api, навіть якщо процес запущено з кореня репозиторію (npm start);
    // змінні оточення процесу (Render) мають перевагу над файлом.
    ConfigModule.forRoot({ isGlobal: true, cache: true, envFilePath: join(PROJECT_ROOT, '.env'), validate: validateEnv }),

    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        ...buildDataSourceOptions({
          DATABASE_URL: config.get('DATABASE_URL'),
          DB_SSL: config.get('DB_SSL'),
          NODE_ENV: config.get('NODE_ENV'),
          DB_HOST: config.get('DB_HOST'),
          DB_PORT: config.get('DB_PORT'),
          DB_USER: config.get('DB_USER'),
          DB_PASSWORD: config.get('DB_PASSWORD'),
          DB_NAME: config.get('DB_NAME'),
        }),
        // Міграції — окремо: npm run migration:run (на Render — у start:render перед стартом)
        migrationsRun: false,
      }),
    }),

    // Статика Nuxt SPA (nuxt generate) на всіх маршрутах, крім /api/*;
    // невідомі шляхи (/pair?code=...) отримують index.html.
    ServeStaticModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const rootPath = resolve(PROJECT_ROOT, config.get<string>('WEB_DIST_PATH', 'web/.output/public'));
        if (!existsSync(join(rootPath, 'index.html'))) {
          new Logger('ServeStatic').warn(
            `Frontend build not found at ${rootPath} — run "npm run build:web"`,
          );
        }
        return buildServeStaticOptions(rootPath);
      },
    }),

    UsersModule,
    AuthModule,
    DevicesModule,
    NotesModule,
    HealthModule,
  ],
})
export class AppModule {}
