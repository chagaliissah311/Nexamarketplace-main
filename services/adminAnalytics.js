import prisma from "@/lib/prisma";

export async function getEntertainmentAdminAnalytics() {
  const [events, tickets, checkIns, waitlistEntries, plans] = await Promise.all([
    prisma.event.findMany({
      orderBy: { startsAt: "asc" },
      select: {
        id: true,
        title: true,
        venue: true,
        startsAt: true,
        status: true,
      },
    }),
    prisma.ticket.findMany({
      select: { eventId: true, price: true },
    }),
    prisma.eventCheckIn.findMany({
      select: { eventId: true },
    }),
    prisma.eventWaitlistEntry.findMany({
      select: { eventId: true, status: true },
    }),
    prisma.subscriptionPlan.findMany({
      select: {
        id: true,
        name: true,
        slug: true,
        interval: true,
        price: true,
        subscriptions: {
          select: { id: true, status: true },
        },
      },
    }),
  ]);

  const ticketsByEvent = tickets.reduce((map, ticket) => {
    map[ticket.eventId] = (map[ticket.eventId] || 0) + 1;
    return map;
  }, {});

  const checkedInByEvent = checkIns.reduce((map, checkIn) => {
    map[checkIn.eventId] = (map[checkIn.eventId] || 0) + 1;
    return map;
  }, {});

  const waitlistByEvent = waitlistEntries.reduce((map, entry) => {
    map[entry.eventId] = (map[entry.eventId] || 0) + 1;
    return map;
  }, {});

  const eventStats = events.map((event) => ({
    id: event.id,
    title: event.title,
    venue: event.venue,
    startsAt: event.startsAt,
    status: event.status,
    ticketsSold: ticketsByEvent[event.id] || 0,
    checkedIn: checkedInByEvent[event.id] || 0,
    waitlistCount: waitlistByEvent[event.id] || 0,
  }));

  const planStats = plans.map((plan) => ({
    id: plan.id,
    name: plan.name,
    slug: plan.slug,
    interval: plan.interval,
    price: plan.price,
    activeSubscribers: (plan.subscriptions || []).filter((subscription) => subscription.status === "ACTIVE").length,
  }));

  const revenueFromTickets = tickets.reduce((sum, ticket) => sum + Number(ticket.price || 0), 0);

  return {
    totalEvents: events.length,
    totalTicketsIssued: tickets.length,
    totalCheckedIn: checkIns.length,
    totalWaitlisted: waitlistEntries.length,
    totalRevenueFromTickets: revenueFromTickets,
    events: eventStats,
    planStats,
  };
}
