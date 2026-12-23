import { readdir, readFile } from 'node:fs/promises'
import { and, eq, isNull } from 'drizzle-orm'
import { db } from '../../src/lib/db/client'
import { menuItems } from '../../src/lib/db/schema'
import { processImage } from '../../src/lib/images'

/** Replace starter illustrations only; never overwrite a restaurant's existing photo. */
export async function importRestaurantPhotos(): Promise<number> {
  const folder = 'data/photos/restaurant'
  let count = 0
  for (const filename of await readdir(folder)) {
    if (!/^[a-z0-9-]+\.png$/.test(filename)) continue
    const slug = filename.slice(0, -4)
    const dish = await db.select().from(menuItems).where(eq(menuItems.slug, slug)).get()
    if (!dish || (dish.image && dish.imageSource !== 'temporary')) continue
    const image = await processImage(await readFile(`${folder}/${filename}`), 'dish')
    // Recheck the image source in the update so a concurrent owner upload wins.
    const updated = await db
      .update(menuItems)
      .set({
        image,
        imageSource: 'owner',
        imageCredit: null,
        imageAltFr: dish.nameFr,
        imageAltAr: dish.nameAr,
        imageAltEn: dish.nameEn,
      })
      .where(
        and(
          eq(menuItems.id, dish.id),
          dish.image ? eq(menuItems.imageSource, 'temporary') : isNull(menuItems.image),
        ),
      )
      .returning({ id: menuItems.id })
    count += updated.length
  }
  return count
}
