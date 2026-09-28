// Products created behind organizer events exist for ticket checkout and order
// accounting. Custom in-person services without an organizer event remain public.
export const publicProductWhere = Object.freeze({
  NOT: [
    { category: "KENYAN_RENTAL_HOUSES" },
    { event: { is: { organizerName: { not: null } } } },
    { archivedAt: { not: null } },
  ],
});
