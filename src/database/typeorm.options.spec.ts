import { buildDataSourceOptions, resolveSsl } from './typeorm.options.js';

const URL = 'postgres://u:p@db.example.com:5432/fridgenote';

describe('resolveSsl', () => {
  it('enables SSL without certificate check for DATABASE_URL in production', () => {
    expect(resolveSsl({ DATABASE_URL: URL, NODE_ENV: 'production' })).toEqual({ rejectUnauthorized: false });
  });

  it('keeps SSL off locally and for DB_* connections', () => {
    expect(resolveSsl({ DATABASE_URL: URL, NODE_ENV: 'development' })).toBe(false);
    expect(resolveSsl({ DB_HOST: 'localhost', NODE_ENV: 'production' })).toBe(false);
  });

  it('lets DB_SSL override the default', () => {
    expect(resolveSsl({ DATABASE_URL: URL, NODE_ENV: 'production', DB_SSL: 'false' })).toBe(false);
    expect(resolveSsl({ DB_HOST: 'localhost', DB_SSL: 'true' })).toEqual({ rejectUnauthorized: false });
  });
});

describe('buildDataSourceOptions', () => {
  it('prefers DATABASE_URL over DB_*', () => {
    const options = buildDataSourceOptions({ DATABASE_URL: URL, DB_HOST: 'ignored', NODE_ENV: 'production' });
    expect(options).toMatchObject({ type: 'postgres', url: URL, ssl: { rejectUnauthorized: false } });
    expect(options).not.toHaveProperty('host');
  });
});
