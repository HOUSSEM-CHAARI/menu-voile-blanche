import { z } from 'zod'

const schema = z.object({
  DATABASE_URL: z.string().min(1).default('file:./data/menu.db'),
  DATABASE_AUTH_TOKEN: z.string().optional(),
  PUBLIC_BASE_URL: z.url().default('http://localhost:4321'),
  UPLOAD_DIR: z.string().min(1).default('./data/uploads'),
  /** Set automatically by a connected Vercel Blob store in production. */
  BLOB_READ_WRITE_TOKEN: z.string().optional(),
  /** Newer Blob stores: the store id, with requests authenticated by Vercel (OIDC). */
  BLOB_STORE_ID: z.string().optional(),
  /** "public" or "private", as chosen when the Blob store was created. Detected when unset. */
  BLOB_ACCESS: z.enum(['public', 'private']).optional(),
  ADMIN_USERNAME: z.string().optional(),
  ADMIN_PASSWORD: z.string().optional(),
  NODE_ENV: z.string().optional(),
})

/** Empty strings in .env mean "not set". */
function clean(source: NodeJS.ProcessEnv): Record<string, string> {
  return Object.fromEntries(
    Object.entries(source).filter((entry): entry is [string, string] => Boolean(entry[1])),
  )
}

/**
 * Vercel's Turso integration exposes TURSO_*.
 *
 * Prefer those values inside a Vercel function even when older DATABASE_* variables
 * still exist on the project. This avoids a stale/manual connection taking precedence
 * over the database currently attached by the integration. Elsewhere, DATABASE_* keeps
 * its usual precedence and TURSO_* remains a convenient fallback.
 */
function databaseEnvironment(source: NodeJS.ProcessEnv): Record<string, string> {
  const values = clean(source)
  // VERCEL is set at function runtime; VERCEL_ENV is set during Vercel builds.
  const useVercelTurso =
    (source.VERCEL === '1' || Boolean(source.VERCEL_ENV)) && Boolean(values.TURSO_DATABASE_URL)

  if ((useVercelTurso || !values.DATABASE_URL) && values.TURSO_DATABASE_URL) {
    values.DATABASE_URL = values.TURSO_DATABASE_URL
  }
  if ((useVercelTurso || !values.DATABASE_AUTH_TOKEN) && values.TURSO_AUTH_TOKEN) {
    values.DATABASE_AUTH_TOKEN = values.TURSO_AUTH_TOKEN
  }
  return values
}

export const env = schema.parse(databaseEnvironment(process.env))

/** Vercel functions have no persistent, writable project filesystem. */
export const isVercel = process.env.VERCEL === '1'

if (isVercel && env.DATABASE_URL.startsWith('file:')) {
  throw new Error(
    'DATABASE_URL must use a hosted libSQL database in Vercel; local SQLite files are not supported.',
  )
}

if (isVercel && !env.DATABASE_AUTH_TOKEN) {
  throw new Error('DATABASE_AUTH_TOKEN must be configured for the hosted production database.')
}

export const baseUrl = env.PUBLIC_BASE_URL.replace(/\/+$/, '')
