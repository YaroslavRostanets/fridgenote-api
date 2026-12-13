import 'reflect-metadata';
import { validateEnv } from './env.validation.js';

const BASE = { JWT_SECRET: 'x'.repeat(32), GOOGLE_CLIENT_ID: 'id.apps.googleusercontent.com' };

describe('validateEnv', () => {
  it('accepts DATABASE_URL instead of DB_*', () => {
    const env = validateEnv({ ...BASE, DATABASE_URL: 'postgres://u:p@host:5432/db' });
    expect(env.DATABASE_URL).toBe('postgres://u:p@host:5432/db');
    expect(env.NODE_ENV).toBe('development');
  });

  it('requires DB_* without DATABASE_URL', () => {
    expect(() => validateEnv(BASE)).toThrow(/DB_HOST/);
  });
});
