import type { MigrationInterface, QueryRunner } from 'typeorm';

export class InitSchema1795953600000 implements MigrationInterface {
  name = 'InitSchema1795953600000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "users" (
        "id"         uuid         NOT NULL DEFAULT gen_random_uuid(),
        "google_id"  varchar(255) NOT NULL,
        "email"      varchar(320) NOT NULL,
        "name"       varchar(255) NOT NULL,
        "avatar_url" text,
        "created_at" timestamptz  NOT NULL DEFAULT now(),
        CONSTRAINT "PK_users" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_users_google_id" UNIQUE ("google_id"),
        CONSTRAINT "UQ_users_email" UNIQUE ("email")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "devices" (
        "id"            uuid             NOT NULL DEFAULT gen_random_uuid(),
        "hardware_id"   varchar(64)      NOT NULL,
        "user_id"       uuid,
        "name"          varchar(64)      NOT NULL DEFAULT 'Kitchen Magnet',
        "pairing_code"  varchar(16),
        "device_token"  varchar(64)      NOT NULL,
        "battery_level" integer,
        "temperature"   double precision,
        "humidity"      double precision,
        "pressure"      double precision,
        "last_seen_at"  timestamptz,
        CONSTRAINT "PK_devices" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_devices_hardware_id" UNIQUE ("hardware_id"),
        CONSTRAINT "UQ_devices_pairing_code" UNIQUE ("pairing_code"),
        CONSTRAINT "UQ_devices_device_token" UNIQUE ("device_token"),
        CONSTRAINT "FK_devices_user_id" FOREIGN KEY ("user_id")
          REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_devices_user_id" ON "devices" ("user_id")`);

    await queryRunner.query(`
      CREATE TABLE "notes" (
        "id"         uuid        NOT NULL DEFAULT gen_random_uuid(),
        "device_id"  uuid        NOT NULL,
        "black_b64"  text        NOT NULL,
        "red_b64"    text        NOT NULL,
        "is_viewed"  boolean     NOT NULL DEFAULT false,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_notes" PRIMARY KEY ("id"),
        CONSTRAINT "FK_notes_device_id" FOREIGN KEY ("device_id")
          REFERENCES "devices" ("id") ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_notes_device_id_created_at" ON "notes" ("device_id", "created_at")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "notes"`);
    await queryRunner.query(`DROP TABLE "devices"`);
    await queryRunner.query(`DROP TABLE "users"`);
  }
}
