import { migrate } from 'drizzle-orm/libsql/migrator'
import { client, db } from '../../src/lib/db/client'
import { env } from '../../src/lib/env'

export async function runMigrations(): Promise<void> {
  // WAL is a local SQLite setting; Turso/libSQL rejects this PRAGMA over its remote protocol.
  if (env.DATABASE_URL.startsWith('file:')) await client.execute('PRAGMA journal_mode = WAL')
  await migrate(db, { migrationsFolder: './drizzle' })
}
