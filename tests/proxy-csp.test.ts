import { afterEach, describe, expect, it } from 'vitest'

import { buildCsp } from '../lib/contentSecurityPolicy'

const originalNodeEnv = process.env.NODE_ENV

afterEach(() => {
  Object.defineProperty(process.env, 'NODE_ENV', {
    configurable: true,
    enumerable: true,
    value: originalNodeEnv,
    writable: true,
  })
})

describe('production Content Security Policy', () => {
  it('allows the Cloudflare challenge used by Clerk bot protection', () => {
    Object.defineProperty(process.env, 'NODE_ENV', {
      configurable: true,
      enumerable: true,
      value: 'production',
      writable: true,
    })

    const directives = Object.fromEntries(
      buildCsp()
        .split('; ')
        .map((directive) => {
          const [name, ...sources] = directive.split(' ')
          return [name, sources]
        }),
    )

    for (const directive of ['script-src', 'connect-src', 'frame-src']) {
      expect(directives[directive]).toContain('https://challenges.cloudflare.com')
    }
    expect(directives['connect-src']).toContain('https://*.ingest.sentry.io')
    expect(directives['connect-src']).toContain('https://*.ingest.us.sentry.io')
    expect(directives['connect-src']).toContain('https://*.ingest.de.sentry.io')
    expect(directives['frame-src']).toContain('https://www.tiktok.com')
  })
})
