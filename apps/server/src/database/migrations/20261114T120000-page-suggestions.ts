import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable('page_suggestions')
    .addColumn('id', 'uuid', (col) =>
      col.primaryKey().defaultTo(sql`gen_uuid_v7()`),
    )
    .addColumn('page_id', 'uuid', (col) =>
      col.notNull().references('pages.id').onDelete('cascade'),
    )
    .addColumn('workspace_id', 'uuid', (col) =>
      col.notNull().references('workspaces.id'),
    )
    .addColumn('author_id', 'uuid', (col) =>
      col.notNull().references('users.id'),
    )
    .addColumn('reviewer_id', 'uuid', (col) => col.references('users.id'))
    .addColumn('selection', 'jsonb', (col) => col.notNull())
    .addColumn('original_text', 'text', (col) => col.notNull())
    .addColumn('replacement_text', 'text', (col) => col.notNull())
    .addColumn('status', 'varchar(16)', (col) =>
      col.notNull().defaultTo('pending'),
    )
    .addColumn('created_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`now()`),
    )
    .addColumn('reviewed_at', 'timestamptz')
    .execute();
  await db.schema
    .createIndex('page_suggestions_page_id_idx')
    .on('page_suggestions')
    .column('page_id')
    .execute();
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropTable('page_suggestions').execute();
}
