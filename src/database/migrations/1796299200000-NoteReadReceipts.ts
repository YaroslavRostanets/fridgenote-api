import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Черга непрочитаних: коли магніт отримав нотатку (delivered_at) і коли її прогорнули кнопкою (read_at).
 * Уже завантажені раніше нотатки (is_viewed) вважаємо прочитаними, щоб вони не повернулися в чергу;
 * точного часу немає — беремо created_at. Решта лишається в черзі.
 */
export class NoteReadReceipts1796299200000 implements MigrationInterface {
  name = 'NoteReadReceipts1796299200000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "notes" ADD "delivered_at" timestamptz NULL, ADD "read_at" timestamptz NULL`);
    await queryRunner.query(`
      UPDATE "notes" SET "delivered_at" = "created_at", "read_at" = "created_at" WHERE "is_viewed" = true
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "notes" DROP COLUMN "read_at", DROP COLUMN "delivered_at"`);
  }
}
