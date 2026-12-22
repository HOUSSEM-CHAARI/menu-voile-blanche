/**
 * Restaurant-logo uploads. Unlike dish photos, a logo must keep its original proportions and
 * transparency, so it is validated and stored as one immutable source file rather than cropped.
 */
import { createHash } from 'node:crypto'
import sharp from 'sharp'
import { putFile, removeFiles, StorageError } from './storage'

export const MAX_LOGO_UPLOAD_BYTES = 2 * 1024 * 1024
const MAX_LOGO_PIXELS = 40_000_000
const RASTER_EXTENSIONS = new Map([
  ['jpeg', 'jpg'],
  ['png', 'png'],
  ['webp', 'webp'],
])
const SAFE_SVG_ELEMENTS = new Set([
  'svg',
  'g',
  'path',
  'rect',
  'circle',
  'ellipse',
  'line',
  'polyline',
  'polygon',
  'defs',
  'lineargradient',
  'radialgradient',
  'stop',
  'clippath',
  'mask',
  'title',
  'desc',
])

export class LogoError extends Error {}

function asSvg(input: Buffer): string | null {
  try {
    const text = new TextDecoder('utf-8', { fatal: true })
      .decode(input)
      .replace(/^\uFEFF/, '')
      .trim()
    return /^(?:<\?xml\s[^>]*\?>\s*)?<svg\b/i.test(text) ? text : null
  } catch {
    return null
  }
}

/**
 * SVGs are useful for marks, but are active XML. Accept a deliberately small, presentation-only
 * subset: no scriptable elements, events, external resources or entity expansion.
 */
export function sanitizeLogoSvg(input: string): Buffer {
  if (!/<\/svg>\s*$/i.test(input)) throw new LogoError('Le fichier SVG est incomplet.')
  if (
    /<!doctype|<!entity|<\/?(?:script|foreignobject|iframe|object|embed|audio|video|image|animate|set)\b/i.test(
      input,
    ) ||
    /\son[a-z]+\s*=/i.test(input) ||
    /(?:\bxlink:href|\bhref|\bsrc)\s*=/i.test(input) ||
    /@import|expression\s*\(|behavior\s*:/i.test(input)
  ) {
    throw new LogoError('Ce SVG contient des éléments non autorisés.')
  }
  for (const match of input.matchAll(/<\/?([a-z][\w:-]*)\b/gi)) {
    if (!SAFE_SVG_ELEMENTS.has((match[1] ?? '').toLowerCase())) {
      throw new LogoError('Ce SVG contient un élément non autorisé.')
    }
  }
  for (const match of input.matchAll(/url\(\s*(['"]?)(.*?)\1\s*\)/gi)) {
    if (!/^#[a-z][\w.-]*$/i.test(match[2] ?? '')) {
      throw new LogoError('Ce SVG référence une ressource externe non autorisée.')
    }
  }
  return Buffer.from(input, 'utf8')
}

/** Validates a PNG, JPG, WebP or secure SVG and saves it under a content-addressed URL. */
export async function storeLogo(input: Buffer): Promise<string> {
  if (input.byteLength > MAX_LOGO_UPLOAD_BYTES) {
    throw new LogoError('Le logo dépasse 2 Mo.')
  }

  const svg = asSvg(input)
  let data: Buffer
  let extension: string
  if (svg) {
    data = sanitizeLogoSvg(svg)
    extension = 'svg'
  } else {
    const metadata = await sharp(input, { failOn: 'error', limitInputPixels: MAX_LOGO_PIXELS })
      .metadata()
      .catch(() => null)
    const format = metadata?.format ? RASTER_EXTENSIONS.get(metadata.format) : undefined
    if (!metadata || !format) {
      throw new LogoError('Format non pris en charge : utilisez un PNG, JPG, WebP ou SVG sécurisé.')
    }
    if (!metadata.width || !metadata.height) {
      throw new LogoError('Les dimensions du logo sont invalides.')
    }
    data = input
    extension = format
  }

  const key = createHash('sha256').update(data).digest('hex')
  return putFile(`logos/${key}/logo.${extension}`, data)
}

/** Removes a former managed logo after it has been replaced or reset to the default. */
export async function deleteLogo(url: string | null | undefined): Promise<void> {
  if (!url) return
  let path: string
  try {
    path = new URL(url, 'http://local').pathname
  } catch {
    return
  }
  const match = path.match(/(?:^|\/)logos\/([a-f0-9]{64})\/logo\.(?:jpg|png|webp|svg)$/i)
  if (match?.[1]) await removeFiles(`logos/${match[1].toLowerCase()}`)
}

/** Message intended for the authenticated back office; unexpected storage failures are logged. */
export function logoErrorMessage(error: unknown): string {
  if (error instanceof LogoError || error instanceof StorageError) return error.message
  console.error('[logo]', error)
  return 'Le logo n’a pas pu être enregistré. Vérifiez le fichier puis réessayez.'
}
