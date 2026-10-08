import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ store: vi.fn(), products: vi.fn() }))
vi.mock('@/modules/stores/index.js', () => ({ findPublicStoreById: mocks.store, findPublicStoreServices: mocks.products }))
vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('NOT_FOUND') } }))
vi.mock('next/image', () => ({ default: () => null }))
vi.mock('@/components/VerifiedBadge', () => ({ StoreVerifiedBadge: () => null }))
import StoreVideosPage from '@/app/(public)/stores/[id]/videos/page.jsx'

beforeEach(() => {
  vi.clearAllMocks()
  mocks.store.mockResolvedValue({ id: 'vendor-1', name: 'Eagles' })
  mocks.products.mockResolvedValue([])
})
afterEach(cleanup)

it('renders the vendor’s video and links to its product and store', async () => {
  mocks.products.mockResolvedValue([{ id: 'dance', name: 'Dance', videoPreviews: ['https://youtu.be/dQw4w9WgXcQ'] }])
  render(await StoreVideosPage({ params: Promise.resolve({ id: 'vendor-1' }) }))
  expect(mocks.products).toHaveBeenCalledWith('vendor-1')
  expect(screen.getByTitle('Dance — video 1').getAttribute('src')).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ')
  expect(screen.getByRole('link', { name: /View product/ }).getAttribute('href')).toBe('/items/dance')
  expect(screen.getByRole('link', { name: /Back to Eagles/ }).getAttribute('href')).toBe('/stores/vendor-1')
})
it('provides an empty state for vendors without videos', async () => {
  render(await StoreVideosPage({ params: Promise.resolve({ id: 'vendor-1' }) }))
  expect(screen.getByText('Videos are on the way')).toBeTruthy()
})
it('renders a TikTok player on the vendor video page', async () => {
  mocks.products.mockResolvedValue([{ id: 'dance', name: 'Dance', videoPreviews: ['https://www.tiktok.com/@scout2015/video/6718335390845095173'] }])
  render(await StoreVideosPage({ params: Promise.resolve({ id: 'vendor-1' }) }))
  expect(screen.getByTitle('Dance — video 1').getAttribute('src')).toBe('https://www.tiktok.com/player/v1/6718335390845095173?autoplay=0')
})
it('does not load videos for unavailable stores', async () => {
  mocks.store.mockResolvedValue(null)
  await expect(StoreVideosPage({ params: Promise.resolve({ id: 'hidden' }) })).rejects.toThrow('NOT_FOUND')
  expect(mocks.products).not.toHaveBeenCalled()
})
