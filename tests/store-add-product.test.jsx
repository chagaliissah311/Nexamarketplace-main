import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/image', () => ({
  // eslint-disable-next-line @next/next/no-img-element -- test double for next/image
  default: ({ alt, unoptimized: _unoptimized, ...props }) => <img alt={alt} {...props} />,
}))

vi.mock('@/lib/imageKitClientUpload', () => ({
  uploadToImageKit: vi.fn(),
}))

import StoreAddProduct from '@/app/store/add-product/page.jsx'
import { uploadToImageKit } from '@/lib/imageKitClientUpload'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('store add-product form', () => {
  it.each(['https://youtu.be/dQw4w9WgXcQ', 'https://vt.tiktok.com/ZSbgWdUT8/'])('submits video URL %s without uploading a video file', async videoUrl => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true, json: async () => ({ store: { storeType: 'GENERAL' } }) })
    render(<StoreAddProduct />)
    fireEvent.change(screen.getByPlaceholderText('Enter product name'), { target: { value: 'Dance lesson' } })
    fireEvent.change(screen.getByPlaceholderText('Enter product description'), { target: { value: 'Learn a dance' } })
    fireEvent.change(screen.getByLabelText('Offer Price (kshs)'), { target: { value: '100' } })
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'DANCE' } })
    fireEvent.change(screen.getByLabelText('Video URL (optional)'), { target: { value: videoUrl } })
    fireEvent.click(screen.getByTestId('submit-product'))
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalledWith('/api/store/product', expect.objectContaining({ method: 'POST' })))
    const request = globalThis.fetch.mock.calls.find(([url]) => url === '/api/store/product')[1]
    expect(JSON.parse(request.body).videoPreviews).toEqual([videoUrl])
    expect(uploadToImageKit).not.toHaveBeenCalled()
    await screen.findByRole('status')
  })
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
