// DataSource для TypeORM CLI (міграції). Запуск: npm run migration:run
import { resolve } from 'node:path';
import dotenv from 'dotenv';
import { DataSource } from 'typeorm';
import { buildDataSourceOptions } from './typeorm.options.js';

// .env з кореня fridgenote-api (dist/database -> ../..), незалежно від поточної папки
dotenv.config({ path: resolve(import.meta.dirname, '..', '..', '.env'), quiet: true });

export default new DataSource(buildDataSourceOptions(process.env));
