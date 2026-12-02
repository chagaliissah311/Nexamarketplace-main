import { beforeEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ auth: vi.fn(), owned: vi.fn(), organizerTicket: vi.fn(), build: vi.fn(), qr: vi.fn() }));
vi.mock('@clerk/nextjs/server', () => ({ auth: mocks.auth }));
vi.mock('@/modules/ticketing', () => ({ getOwnedTicket: mocks.owned, getOrganizerTicket: mocks.organizerTicket, resendOwnedTicket: vi.fn(), transferOwnedTicket: vi.fn() }));
vi.mock('@/lib/logger', () => ({ default: { child: () => ({ error: vi.fn() }) } }));
vi.mock('@/lib/ticketPdf', () => ({ buildTicketPdf: mocks.build }));
vi.mock('@/lib/ticketQr', () => ({ createTicketQrCode: mocks.qr }));
import { GET } from '@/app/api/tickets/[ticketCode]/route';
const ticket = { ticketCode: 'CODE', qrCode: 'qr', tier: { name: 'VIP' }, event: { title: 'Show', startsAt: '2026-12-01T12:00:00Z' } };
const context = { params: Promise.resolve({ ticketCode: 'CODE' }) };
const request = (format = '') => new Request('https://example.com/api/tickets/CODE?format=' + format);
beforeEach(() => { vi.clearAllMocks(); mocks.auth.mockResolvedValue({ userId: 'organizer' }); mocks.owned.mockResolvedValue(ticket); mocks.organizerTicket.mockResolvedValue(ticket); mocks.build.mockResolvedValue(new Uint8Array([37, 80, 68, 70])); });
it('renders an authorized ticket as a private PDF download', async () => {
 const response = await GET(request('pdf'), context);
 expect(response.status).toBe(200);
 expect(response.headers.get('content-type')).toBe('application/pdf');
 expect(response.headers.get('cache-control')).toBe('private, no-store');
 expect(mocks.organizerTicket).toHaveBeenCalledWith('organizer', 'CODE');
 expect(mocks.build).toHaveBeenCalledWith(ticket, 'qr');
});
it('preserves authentication and ownership checks', async () => {
 mocks.auth.mockResolvedValueOnce({ userId: null }); expect((await GET(request('pdf'), context)).status).toBe(401);
 mocks.organizerTicket.mockRejectedValueOnce(new Error('TICKET_FORBIDDEN')); expect((await GET(request('pdf'), context)).status).toBe(403);
 mocks.owned.mockResolvedValueOnce(null); expect((await GET(request(), context)).status).toBe(404);
});
it('keeps QR codes, ticket codes and tiers in ticket details', async () => {
 expect(await (await GET(request(), context)).json()).toEqual({ ticket });
});
it('keeps calendar downloads', async () => {
 const response = await GET(request('calendar'), context);
 expect(response.status).toBe(200); expect(await response.text()).toContain('BEGIN:VCALENDAR');
});
