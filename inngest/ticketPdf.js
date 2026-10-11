import { inngest } from "./client";

// Retain this handler so previously queued PDF requests drain safely.
// Ticket issuance, QR codes and email delivery run separately.
export const generateTicketPdf = inngest.createFunction({
  id: "generate-ticket-pdf",
  retries: 0,
  triggers: [{ event: "ticket/pdf.requested" }],
}, async () => ({ skipped: true, reason: "Ticket PDF generation is disabled" }));
