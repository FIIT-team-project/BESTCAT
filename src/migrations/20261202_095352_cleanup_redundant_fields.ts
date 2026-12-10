import { type MigrateUpArgs, type MigrateDownArgs, sql } from '@payloadcms/db-sqlite'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.transaction(async (tx) => {
    // Payload records the migration after the schema changes commit.
    const showColumns = await tx.all<{ name: string }>(sql`PRAGMA table_info('shows');`)
    if (!showColumns.some(({ name }) => name === 'date_from')) return

    await tx.run(sql`
      UPDATE shows
      SET start_date = COALESCE(start_date, date_from),
          end_date = COALESCE(end_date, date_to)
      WHERE (start_date IS NULL AND date_from IS NOT NULL)
         OR (end_date IS NULL AND date_to IS NOT NULL)
    `)
    await tx.run(sql`ALTER TABLE shows DROP COLUMN date_from`)
    await tx.run(sql`ALTER TABLE shows DROP COLUMN date_to`)
    await tx.run(sql`ALTER TABLE events DROP COLUMN judgement_number`)
    await tx.run(sql`ALTER TABLE cats DROP COLUMN ring_type`)
    await tx.run(sql`ALTER TABLE cat_event_entries DROP COLUMN text_rating`)
  })
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.transaction(async (tx) => {
    const showColumns = await tx.all<{ name: string }>(sql`PRAGMA table_info('shows');`)
    if (showColumns.some(({ name }) => name === 'date_from')) return

    await tx.run(sql`ALTER TABLE shows ADD COLUMN date_from text`)
    await tx.run(sql`ALTER TABLE shows ADD COLUMN date_to text`)
    await tx.run(sql`UPDATE shows SET date_from = start_date, date_to = end_date`)
    await tx.run(sql`ALTER TABLE events ADD COLUMN judgement_number numeric`)
    await tx.run(sql`ALTER TABLE cats ADD COLUMN ring_type text`)
    await tx.run(sql`ALTER TABLE cat_event_entries ADD COLUMN text_rating text`)
  })
}
