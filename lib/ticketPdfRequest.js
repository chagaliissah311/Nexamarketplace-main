export function ticketPdfRequest(ticketId, now = Date.now()) {
  return {
    // Collapse repeated clicks while allowing recovery after exhausted retries.
    id: `ticket-pdf:${ticketId}:${Math.floor(now / 60000)}`,
    name: "ticket/pdf.requested",
    data: { ticketId },
  };
}
