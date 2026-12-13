import { plainToInstance } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  Min,
  MinLength,
  ValidateIf,
  validateSync,
} from 'class-validator';

/** Без DATABASE_URL потрібні окремі DB_* (локальний PostgreSQL). */
const withoutDatabaseUrl = (env: EnvironmentVariables) => !env.DATABASE_URL;

/** Змінні оточення, без яких застосунок не стартує. Локально — з `.env`, на Render — з налаштувань сервісу. */
export class EnvironmentVariables {
  @IsOptional() @IsIn(['development', 'production', 'test'])
  NODE_ENV: string = 'development';

  @IsOptional() @IsInt() @Min(1) @Max(65535)
  PORT: number = 3001;

  /** postgres://user:pass@host:5432/db (Render, Neon...). Має перевагу над DB_*. */
  @IsOptional() @IsString() @IsNotEmpty()
  DATABASE_URL?: string;

  /** true/false — примусово; порожнє — SSL лише для DATABASE_URL при NODE_ENV=production. */
  @IsOptional() @IsIn(['', 'true', 'false', '1', '0', 'yes', 'no', 'on', 'off', 'require', 'disable'])
  DB_SSL?: string;

  @ValidateIf(withoutDatabaseUrl) @IsString() @IsNotEmpty()
  DB_HOST: string;

  @ValidateIf(withoutDatabaseUrl) @IsInt() @Min(1) @Max(65535)
  DB_PORT: number = 5432;

  @ValidateIf(withoutDatabaseUrl) @IsString() @IsNotEmpty()
  DB_USER: string;

  @ValidateIf(withoutDatabaseUrl) @IsString()
  DB_PASSWORD: string;

  @ValidateIf(withoutDatabaseUrl) @IsString() @IsNotEmpty()
  DB_NAME: string;

  /** HS256: щонайменше 32 символи. */
  @IsString() @MinLength(32)
  JWT_SECRET: string;

  @IsOptional() @IsString()
  JWT_EXPIRES_IN: string = '7d';

  @IsString() @IsNotEmpty()
  GOOGLE_CLIENT_ID: string;

  /** Через кому. Потрібно лише для Nuxt dev server; у продакшні фронтенд на тому самому домені. */
  @IsOptional() @IsString()
  CORS_ORIGINS: string = 'http://localhost:3000';

  /** Відносно кореня fridgenote-api. */
  @IsOptional() @IsString()
  WEB_DIST_PATH: string = 'web/.output/public';

  /** Задає Render (https://<service>.onrender.com): за ним сервер сам себе пінгує, щоб не засинати. */
  @ValidateIf((env: EnvironmentVariables) => Boolean(env.RENDER_EXTERNAL_URL)) // порожнє = не задано
  @IsUrl({ require_tld: false, require_protocol: true })
  RENDER_EXTERNAL_URL?: string;
}

export function validateEnv(config: Record<string, unknown>): EnvironmentVariables {
  const env = plainToInstance(EnvironmentVariables, config, { enableImplicitConversion: true });
  const errors = validateSync(env, { skipMissingProperties: false });
  if (errors.length > 0) {
    const details = errors.map((e) => `${e.property}: ${Object.values(e.constraints ?? {}).join(', ')}`);
    throw new Error(`Invalid environment (.env):\n  ${details.join('\n  ')}`);
  }
  return env;
}
