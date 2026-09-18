// Products created behind organizer events exist for ticket checkout and order
// accounting. They are not ordinary marketplace listings and must stay out of
// every public product surface.
export const publicProductWhere = Object.freeze({
  NOT: [
    { category: "KENYAN_RENTAL_HOUSES" },
    { type: { in: ["LIVE_STREAM_EVENT", "IN_PERSON_SESSION"] } },
    { event: { is: { organizerName: { not: null } } } },
  ],
});
