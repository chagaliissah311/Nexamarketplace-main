import { describe, expect, it } from 'vitest'
import { findShopCategory, SHOP_CATEGORIES } from '@/lib/shopCategories'

describe('shop categories', () => {
  it('exposes only the requested retail categories', () => {
    expect(SHOP_CATEGORIES.map(({ name }) => name)).toEqual([
      'Fashion',
      'Home & Living',
      'Art & Design',
    ])
  })

  it('maps the Fashion page to the category saved by the product form', () => {
    expect(findShopCategory('fashion')?.value).toBe('FASHION')
  })
})
