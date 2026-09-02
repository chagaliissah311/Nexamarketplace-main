import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/image', () => ({
  // eslint-disable-next-line @next/next/no-img-element -- test double for next/image
  default: ({ alt, unoptimized: _unoptimized, ...props }) => <img alt={alt} {...props} />,
}))

vi.mock('@/lib/imageKitClientUpload', () => ({
  uploadToImageKit: vi.fn(),
}))

import StoreAddProduct from '@/app/store/add-product/page.jsx'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('store add-product form', () => {
  it('shows an inline error when required product details are missing', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ store: { storeType: 'GENERAL' } }),
    })

    render(<StoreAddProduct />)
    fireEvent.click(screen.getByTestId('submit-product'))

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Add a name, description, category, and a price greater than zero.',
    )
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalledTimes(1))
  })
})
