// Recover the purchased tier for older tickets issued without their order's tier.
export async function resolveTicketDetails(ticket, db) {
  if (!ticket) return ticket;
  const item = ticket.order?.orderItems?.find((entry) => entry.productId === ticket.event?.productId);
  let tier = ticket.tier;
  if (item?.ticketTierId && item.ticketTierId !== ticket.tierId) {
    tier = await db.eventTicketTier.findFirst({ where: { id: item.ticketTierId, eventId: ticket.eventId } });
    if (!tier) throw new Error("Purchased ticket tier could not be found");
  }
  return { ...ticket, tier, tierId: tier?.id || ticket.tierId, seatLabel: ticket.seatLabel === "General Admission" ? null : ticket.seatLabel };
}
