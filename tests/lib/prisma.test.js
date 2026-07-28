import { describe, expect, it } from 'vitest'
import { cleanConnectionString } from '@/lib/prisma.js'

describe('cleanConnectionString', () => {
  it('uses explicit verify-full SSL mode for pooler URLs and removes unsupported params', () => {
    const input = 'postgresql://user:pass@ep-example-pooler.us-east-1.aws.neon.tech/db?sslmode=require&channel_binding=require&connect_timeout=30'

    const result = cleanConnectionString(input)

    expect(result).toContain('sslmode=verify-full')
    expect(result).not.toContain('channel_binding=')
    expect(result).toContain('connect_timeout=5')
    expect(result).toContain('statement_timeout=30000')
  })

  it('keeps direct URLs explicit and adds safe timeouts', () => {
    const input = 'postgresql://user:pass@ep-example.us-east-1.aws.neon.tech/db?sslmode=verify-full&connect_timeout=30'

    const result = cleanConnectionString(input)

    expect(result).toContain('sslmode=verify-full')
    expect(result).toContain('connect_timeout=5')
    expect(result).toContain('lock_timeout=5000')
  })
})
