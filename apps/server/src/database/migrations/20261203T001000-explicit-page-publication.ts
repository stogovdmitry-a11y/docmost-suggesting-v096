import { Kysely } from 'kysely';

// Existing links must remain blocked by page restrictions until republished.
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .alterTable('shares')
    .addColumn('allow_restricted_page', 'boolean', (col) =>
      col.notNull().defaultTo(false),
    )
    .execute();
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema
    .alterTable('shares')
    .dropColumn('allow_restricted_page')
    .execute();
}
