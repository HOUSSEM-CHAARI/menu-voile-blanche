import { afterEach, describe, expect, it, vi } from 'vitest'

const put = vi.fn()
const get = vi.fn()
vi.mock('@upstash/blob', () => ({
  Bucket: class {
    put = put
    get = get
  },
}))

afterEach(() => {
  vi.unstubAllEnvs()
  vi.clearAllMocks()
})

describe('private Upstash media', () => {
  it('writes a distinct proxy URL and reads the stored bytes', async () => {
    vi.resetModules()
    vi.stubEnv('UPSTASH_BLOB_TOKEN', 'test-token')
    put.mockResolvedValue({})
    get.mockResolvedValue({ body: new Blob(['image bytes']).stream() })
    const storage = await import('./storage')
    expect(await storage.putFile('abcd/640.webp', Buffer.from('image bytes'))).toBe(
      '/media/upstash/abcd/640.webp',
    )
    expect(put).toHaveBeenCalledWith('abcd/640.webp', expect.any(Buffer), {
      contentType: 'image/webp',
    })
    expect((await storage.readStoredFile('upstash/abcd/640.webp'))?.toString()).toBe('image bytes')
  })
})
