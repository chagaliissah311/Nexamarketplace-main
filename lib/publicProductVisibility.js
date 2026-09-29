// Event-backed products exist for ticket checkout and order accounting, not
// product discovery. Services without an event remain public.
export const publicProductWhere = Object.freeze({
  NOT: [
    { category: "KENYAN_RENTAL_HOUSES" },
    { event: { isNot: null } },
    { archivedAt: { not: null } },
  ],
});
