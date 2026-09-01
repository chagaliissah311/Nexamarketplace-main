import { describe, it, expect } from 'vitest'
import { formatCategoryLabel, formatPrice } from '../lib/storefrontFormatting.js'

describe('storefrontFormatting', () => {
  it('formats category labels without raw underscores', () => {
    expect(formatCategoryLabel('KENYAN_RENTAL_HOUSES')).toBe('Kenyan Rental Houses')
    expect(formatCategoryLabel('')).toBe('Marketplace')
  })

  it('formats price display with a fallback for missing values', () => {
    expect(formatPrice(12000)).toBe('KSh 12,000')
    expect(formatPrice(null)).toBe('Price on request')
  })
})
