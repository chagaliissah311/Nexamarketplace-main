import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { pushMock, getTokenMock, toastSuccessMock, toastErrorMock, uploadMock } = vi.hoisted(() => ({
  pushMock: vi.fn(),
  getTokenMock: vi.fn().mockResolvedValue('test-token'),
  toastSuccessMock: vi.fn(),
  toastErrorMock: vi.fn(),
  uploadMock: vi.fn().mockResolvedValue({ url: 'https://example.com/rental.jpg' }),
}))

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock }),
}))

vi.mock('@clerk/nextjs', () => ({
  useAuth: () => ({ getToken: getTokenMock }),
}))

vi.mock('@/lib/imageKitClientUpload', () => ({
  uploadToImageKit: uploadMock,
}))

vi.mock('react-hot-toast', () => ({
  toast: {
    success: toastSuccessMock,
    error: toastErrorMock,
  },
}))

vi.mock('next/image', () => ({
  default: ({ alt, ...props }) => <img alt={alt} {...props} />,
}))

import NewRentalPage from '@/app/store/rentals/new/page.jsx'

describe('store rental creation form', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ rental: { id: 'rental-1' } }),
    })
  })

  it('submits multipart form data for the rental upload flow', async () => {
    render(<NewRentalPage />)

    fireEvent.change(screen.getByPlaceholderText('e.g. 2BR Bedsitter in Eldoret CBD'), {
      target: { value: 'Skyline Apartment' },
    })
    fireEvent.change(screen.getByPlaceholderText('e.g. Eldoret, Kapsoya'), {
      target: { value: 'Eldoret, Kapsoya' },
    })
    fireEvent.change(screen.getByPlaceholderText('15000'), {
      target: { value: '18000' },
    })
    fireEvent.change(screen.getByPlaceholderText('Describe the property, amenities, neighborhood, etc.'), {
      target: { value: 'Spacious 2 bedroom apartment with parking.' },
    })

    fireEvent.click(screen.getByRole('button', { name: 'Publish Rental Listing' }))

    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalledTimes(1))

    const [, requestInit] = globalThis.fetch.mock.calls[0]
    expect(requestInit.method).toBe('POST')
    expect(requestInit.body).toBeInstanceOf(FormData)
    expect(requestInit.headers).not.toHaveProperty('Content-Type')
    expect(requestInit.headers.Authorization).toBe('Bearer test-token')
    expect(pushMock).toHaveBeenCalledWith('/store/rentals')
  })
})
