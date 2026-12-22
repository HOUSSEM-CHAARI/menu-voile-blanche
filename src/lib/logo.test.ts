import { describe, expect, it } from 'vitest'
import { LogoError, sanitizeLogoSvg } from './logo'

describe('sanitizeLogoSvg', () => {
  it('accepts a simple logo with a local gradient reference', () => {
    const logo = sanitizeLogoSvg(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">
        <defs><linearGradient id="sea"><stop stop-color="#0d2436" /></linearGradient></defs>
        <path fill="url(#sea)" d="M0 0h10v10H0z" />
      </svg>
    `)
    expect(logo.toString('utf8')).toContain('<svg')
  })

  it('rejects scriptable or externally referenced SVG content', () => {
    expect(() => sanitizeLogoSvg('<svg><script>alert(1)</script></svg>')).toThrow(LogoError)
    expect(() => sanitizeLogoSvg('<svg><path fill="url(https://example.com/a)" /></svg>')).toThrow(
      LogoError,
    )
  })
})
