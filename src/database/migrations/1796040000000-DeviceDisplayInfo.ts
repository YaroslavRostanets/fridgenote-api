import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Параметри екрану з POST /devices/register (model, width, height, colorMode). */
export class DeviceDisplayInfo1796040000000 implements MigrationInterface {
  name = 'DeviceDisplayInfo1796040000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "devices"
        ADD "display_model"  varchar(32),
        ADD "display_width"  integer,
        ADD "display_height" integer,
        ADD "color_mode"     varchar(8)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "devices"
        DROP COLUMN "color_mode",
        DROP COLUMN "display_height",
        DROP COLUMN "display_width",
        DROP COLUMN "display_model"
    `);
  }
}
