import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Місто погоди пристрою: бекенд сам ходить в Open-Meteo і віддає погоду в /devices/sync. Дефолт — Київ. */
export class DeviceLocation1796126400000 implements MigrationInterface {
  name = 'DeviceLocation1796126400000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "devices"
        ADD "city"      varchar(120)     NOT NULL DEFAULT 'Київ',
        ADD "latitude"  double precision NOT NULL DEFAULT 50.4501,
        ADD "longitude" double precision NOT NULL DEFAULT 30.5234,
        ADD "timezone"  varchar(64)      NOT NULL DEFAULT 'Europe/Kyiv'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "devices"
        DROP COLUMN "timezone",
        DROP COLUMN "longitude",
        DROP COLUMN "latitude",
        DROP COLUMN "city"
    `);
  }
}
