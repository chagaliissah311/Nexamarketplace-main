import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
vi.mock('next/image', () => ({ default: ({ alt }) => <span role="img" aria-label={alt} /> }))
vi.mock('@/components/Loading', () => ({ default: () => <p>Loading</p> }))
vi.mock('@/components/PageTitle', () => ({ default: () => <h1>My Access</h1> }))
import AccessPage from '@/app/(public)/access/page.jsx'

afterEach(() => { cleanup(); vi.unstubAllGlobals() })
it('keeps ticket QR, code, tier and actions without a PDF download', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({
    tickets: [{ id: 'ticket-1', ticketCode: 'CODE-123', status: 'ACTIVE', qrCode: 'data:image/png;base64,abc', tier: { name: 'VIP' }, attendeeName: 'Guest', event: { title: 'Show', slug: 'show' } }], grants: [], subscriptions: [],
  }) }))
  render(<AccessPage />)
  expect(await screen.findByText('CODE-123')).toBeTruthy()
  expect(screen.getByText(/VIP/)).toBeTruthy()
  expect(screen.getByRole('img', { name: 'QR code for event ticket' })).toBeTruthy()
  expect(screen.getByRole('link', { name: /Download QR/ })).toBeTruthy()
  expect(screen.getByRole('link', { name: /Add to calendar/ })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Resend' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Transfer' })).toBeTruthy()
  expect(screen.queryByRole('link', { name: /Ticket PDF/ })).toBeNull()
})
