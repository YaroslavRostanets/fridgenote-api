import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Автор нотатки для історії в застосунку. Старі нотатки — без автора (NULL); видалений акаунт → NULL. */
export class NoteAuthor1796212800000 implements MigrationInterface {
  name = 'NoteAuthor1796212800000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "notes" ADD "author_id" uuid NULL`);
    await queryRunner.query(`
      ALTER TABLE "notes"
        ADD CONSTRAINT "FK_notes_author_id" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE SET NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "notes" DROP CONSTRAINT "FK_notes_author_id"`);
    await queryRunner.query(`ALTER TABLE "notes" DROP COLUMN "author_id"`);
  }
}
