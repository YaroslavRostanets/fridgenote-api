import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Нотатки, надіслані до появи черги непрочитаних (старі тести), закриваємо, щоб магніт їх не показував. */
export class MarkLegacyNotesAsRead1796385600000 implements MigrationInterface {
  name = 'MarkLegacyNotesAsRead1796385600000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE "notes"
      SET "delivered_at" = COALESCE("delivered_at", NOW()), "read_at" = COALESCE("read_at", NOW()), "is_viewed" = true
      WHERE "read_at" IS NULL OR "delivered_at" IS NULL
    `);
  }

  public async down(): Promise<void> {
    // Незворотно: які з цих нотаток були непрочитаними, вже не відрізнити
  }
}
