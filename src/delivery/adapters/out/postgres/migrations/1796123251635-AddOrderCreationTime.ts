import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddOrderCreationTime1796123251635 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "orders" ADD "created_at" timestamptz NOT NULL DEFAULT statement_timestamp()`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "orders" DROP COLUMN "created_at"`);
  }
}
