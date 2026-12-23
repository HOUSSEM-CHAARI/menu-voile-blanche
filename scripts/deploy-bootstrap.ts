/**
 * Vercel-only, idempotent deployment bootstrap.
 *
 * The production database is seeded separately from the repository, so the
 * starter illustrations are imported here where Vercel's managed Turso and
 * Blob (OIDC) credentials are available. Existing owner-uploaded photos are
 * never replaced by importTemporaryPhotos().
 */
if (process.env.VERCEL === '1') {
  const { importTemporaryPhotos } = await import('./lib/photos')
  const count = await importTemporaryPhotos()
  console.log(`Production photo bootstrap: ${count} dish(es) imported`)
}
