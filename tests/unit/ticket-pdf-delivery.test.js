import { beforeEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ auth: vi.fn(), owned: vi.fn(), build: vi.fn(), store: vi.fn(), find: vi.fn() }));
vi.mock('@clerk/nextjs/server', () => ({ auth: mocks.auth }));
vi.mock('@/modules/ticketing', () => ({ getOwnedTicket: mocks.owned, resendOwnedTicket: vi.fn(), transferOwnedTicket: vi.fn() }));
vi.mock('@/lib/logger', () => ({ default: { child: () => ({ error: vi.fn() }) } }));
vi.mock('@/lib/ticketPdf.js', () => ({ buildTicketPdf: mocks.build }));
vi.mock('@/lib/ticketStorage', () => ({ storeTicketPdf: mocks.store }));
vi.mock('@/lib/prisma', () => ({ default: { ticket: { findUnique: mocks.find } } }));
vi.mock('@/inngest/client', () => ({ inngest: { createFunction: (config, handler) => ({ config, handler }) } }));
import { GET } from '@/app/api/tickets/[ticketCode]/route';
import { generateTicketPdf } from '@/inngest/ticketPdf';
const ticket = { ticketCode: 'CODE', qrCode: 'qr', tier: { name: 'VIP' }, event: { title: 'Show', startsAt: '2026-12-01T12:00:00Z' } };
const context = { params: Promise.resolve({ ticketCode: 'CODE' }) };
const request = (format = '') => new Request('https://example.com/api/tickets/CODE?format=' + format);
beforeEach(() => { vi.clearAllMocks(); mocks.auth.mockResolvedValue({ userId: 'owner' }); mocks.owned.mockResolvedValue(ticket); });
it('disables PDF downloads without rendering or storage', async () => {
 const response = await GET(request('pdf'), context);
 expect(response.status).toBe(410);
 expect((await response.json()).error).toContain('Access page');
 expect(mocks.build).not.toHaveBeenCalled(); expect(mocks.store).not.toHaveBeenCalled();
});
it('preserves authentication and ownership checks', async () => {
 mocks.auth.mockResolvedValueOnce({ userId: null }); expect((await GET(request('pdf'), context)).status).toBe(401);
 mocks.owned.mockResolvedValueOnce(null); expect((await GET(request('pdf'), context)).status).toBe(404);
});
it('keeps QR codes, ticket codes and tiers in ticket details', async () => {
 expect(await (await GET(request(), context)).json()).toEqual({ ticket });
});
it('keeps calendar downloads', async () => {
 const response = await GET(request('calendar'), context);
 expect(response.status).toBe(200); expect(await response.text()).toContain('BEGIN:VCALENDAR');
});
it('drains pending PDF jobs without database, generation or upload work', async () => {
 expect(await generateTicketPdf.handler({ event: { data: { ticketId: 't1' } } })).toEqual({ skipped: true, reason: 'Ticket PDF generation is disabled' });
 expect(mocks.find).not.toHaveBeenCalled(); expect(mocks.build).not.toHaveBeenCalled(); expect(mocks.store).not.toHaveBeenCalled();
});
