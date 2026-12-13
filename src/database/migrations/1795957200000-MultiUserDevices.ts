import { randomInt } from 'node:crypto';
import type { MigrationInterface, QueryRunner } from 'typeorm';

// Генератор скопійовано сюди навмисно: міграція — знімок, не залежить від майбутніх змін коду.
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
function longCode(): string {
  let s = '';
  for (let i = 0; i < 12; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return `WI-${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}`;
}

/**
 * Пристрій можуть додати собі кілька акаунтів:
 * devices.user_id -> таблиця device_users; pairing_code — постійний довгий код (NOT NULL).
 */
export class MultiUserDevices1795957200000 implements MigrationInterface {
  name = 'MultiUserDevices1795957200000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "device_users" (
        "device_id"  uuid        NOT NULL,
        "user_id"    uuid        NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_device_users" PRIMARY KEY ("device_id", "user_id"),
        CONSTRAINT "FK_device_users_device_id" FOREIGN KEY ("device_id")
          REFERENCES "devices" ("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_device_users_user_id" FOREIGN KEY ("user_id")
          REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_device_users_user_id" ON "device_users" ("user_id")`);

    // Наявні прив'язки переносимо
    await queryRunner.query(`
      INSERT INTO "device_users" ("device_id", "user_id")
      SELECT "id", "user_id" FROM "devices" WHERE "user_id" IS NOT NULL
    `);

    await queryRunner.query(`ALTER TABLE "devices" DROP CONSTRAINT "FK_devices_user_id"`);
    await queryRunner.query(`DROP INDEX "IDX_devices_user_id"`);
    await queryRunner.query(`ALTER TABLE "devices" DROP COLUMN "user_id"`);

    // Старі 4-значні коди легко перебрати — видаємо всім пристроям нові довгі
    await queryRunner.query(`ALTER TABLE "devices" ALTER COLUMN "pairing_code" TYPE varchar(24)`);
    const devices: Array<{ id: string }> = await queryRunner.query(`SELECT "id" FROM "devices"`);
    for (const { id } of devices) {
      await queryRunner.query(`UPDATE "devices" SET "pairing_code" = $1 WHERE "id" = $2`, [longCode(), id]);
    }
    await queryRunner.query(`ALTER TABLE "devices" ALTER COLUMN "pairing_code" SET NOT NULL`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "devices" ADD "user_id" uuid`);
    // Назад лишається лише один (найперший) акаунт на пристрій
    await queryRunner.query(`
      UPDATE "devices" d SET "user_id" = du."user_id"
      FROM (
        SELECT DISTINCT ON ("device_id") "device_id", "user_id"
        FROM "device_users" ORDER BY "device_id", "created_at"
      ) du
      WHERE du."device_id" = d."id"
    `);
    await queryRunner.query(`CREATE INDEX "IDX_devices_user_id" ON "devices" ("user_id")`);
    await queryRunner.query(`
      ALTER TABLE "devices" ADD CONSTRAINT "FK_devices_user_id" FOREIGN KEY ("user_id")
        REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE NO ACTION
    `);
    await queryRunner.query(`DROP TABLE "device_users"`);

    // Старий формат: прив'язані — без коду, неприв'язані — "WI-NNNN"
    await queryRunner.query(`ALTER TABLE "devices" ALTER COLUMN "pairing_code" DROP NOT NULL`);
    await queryRunner.query(`UPDATE "devices" SET "pairing_code" = NULL`);
    const unpaired: Array<{ id: string }> = await queryRunner.query(
      `SELECT "id" FROM "devices" WHERE "user_id" IS NULL`,
    );
    const used = new Set<string>();
    for (const { id } of unpaired) {
      let code: string;
      do code = `WI-${randomInt(1000, 10000)}`;
      while (used.has(code));
      used.add(code);
      await queryRunner.query(`UPDATE "devices" SET "pairing_code" = $1 WHERE "id" = $2`, [code, id]);
    }
    await queryRunner.query(`ALTER TABLE "devices" ALTER COLUMN "pairing_code" TYPE varchar(16)`);
  }
}
