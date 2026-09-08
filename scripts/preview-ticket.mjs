import { mkdir, writeFile } from 'node:fs/promises';
import { buildTicketPdf } from '../lib/ticketPdf.js';
import { createTicketQrCode } from '../lib/ticketQr.js';

// Fictional previews only; no records are created and no purchase is required.
const samples = [
  { name: 'ticket-preview', ticketCode: 'DEMO-MUSIC-001', attendeeName: 'Sample Attendee', tier: { name: 'Standard Admission' }, event: { title: 'Nairobi Music Night', startsAt: '2026-12-12T15:00:00Z', venue: 'City Arts Centre' }, order: { invoiceCode: 'DEMO-RECEIPT-001' } },
  { name: 'ticket-preview-long', ticketCode: 'DEMO-CULTURE-002', attendeeName: 'Alexandra Wanjiku Sample Guest', seatLabel: 'B12', tier: { name: 'VIP Weekend Admission' }, event: { title: 'East African Film, Fashion and Performing Arts Festival', startsAt: '2026-12-19T12:30:00Z', venue: 'The Grand Auditorium, Cultural Centre, Nairobi', venueInstructions: 'Doors open 30 minutes before the event. Please use the main entrance.' }, order: { id: 'demo-receipt-12345678-1234-1234-1234-123456789012' } },
];
await mkdir('output', { recursive: true });
for (const ticket of samples) {
  const bytes = await buildTicketPdf(ticket, await createTicketQrCode(ticket.ticketCode));
  await writeFile(`output/${ticket.name}.pdf`, bytes);
  console.log(`Created output/${ticket.name}.pdf (${bytes.length} bytes)`);
}
