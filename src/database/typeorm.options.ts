import { join } from 'node:path';
import type { DataSourceOptions } from 'typeorm';
import { DeviceUser } from '../devices/device-user.entity.js';
import { Device } from '../devices/device.entity.js';
import { Note } from '../notes/note.entity.js';
import { User } from '../users/user.entity.js';

export const ENTITIES = [User, Device, DeviceUser, Note];

type DbEnv = Record<string, string | number | boolean | undefined>;

const TRUE_VALUES = ['1', 'true', 'yes', 'on', 'require'];
const FALSE_VALUES = ['0', 'false', 'no', 'off', 'disable'];

/**
 * SSL до PostgreSQL. За замовчуванням увімкнений для DATABASE_URL у production (Neon, Supabase,
 * Render Postgres), без перевірки сертифіката — керовані бази часто мають самопідписаний ланцюжок.
 * DB_SSL=true/false перевизначає автоматику (напр. false для бази без SSL).
 */
export function resolveSsl(env: DbEnv): false | { rejectUnauthorized: false } {
  const flag = String(env.DB_SSL ?? '').trim().toLowerCase();
  if (TRUE_VALUES.includes(flag)) return { rejectUnauthorized: false };
  if (FALSE_VALUES.includes(flag)) return false;
  return env.DATABASE_URL && env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false;
}

/**
 * Спільні опції для Nest (TypeOrmModule) і для CLI міграцій (data-source.ts).
 * DATABASE_URL (Render, Neon, Supabase...) має перевагу над DB_*.
 */
export function buildDataSourceOptions(env: DbEnv): DataSourceOptions {
  const connection = env.DATABASE_URL
    ? { url: String(env.DATABASE_URL) }
    : {
        host: String(env.DB_HOST ?? 'localhost'),
        port: Number(env.DB_PORT ?? 5432),
        username: String(env.DB_USER ?? 'postgres'),
        password: String(env.DB_PASSWORD ?? ''),
        database: String(env.DB_NAME ?? 'fridgenote'),
      };

  return {
    type: 'postgres',
    ...connection,
    ssl: resolveSsl(env),
    entities: ENTITIES,
    // Скомпільовані міграції з dist/database/migrations
    migrations: [join(import.meta.dirname, 'migrations', '*.js')],
    migrationsTableName: 'typeorm_migrations',
    // gen_random_uuid() вбудована в PostgreSQL 13+, розширення не потрібне
    uuidExtension: 'pgcrypto',
    synchronize: false,
  };
}
