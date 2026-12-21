import { readEntertainmentAnalytics } from './entertainment-analytics.repository.js'

export async function getEntertainmentAdminAnalytics() {
  const [events, tickets, checkIns, waitlistEntries, plans, bundles] = await readEntertainmentAnalytics()
  const countByEvent = (rows) => rows.reduce((map, row) => ({ ...map, [row.eventId]: (map[row.eventId] || 0) + 1 }), {})
  const ticketCounts = countByEvent(tickets); const checkInCounts = countByEvent(checkIns); const waitlistCounts = countByEvent(waitlistEntries)
  return {
    totalEvents: events.length, totalTicketsIssued: tickets.length, totalCheckedIn: checkIns.length,
    totalWaitlisted: waitlistEntries.length, totalRevenueFromTickets: tickets.filter((ticket) => !ticket.bundleGroupId).reduce((sum, ticket) => sum + Number(ticket.price || 0), 0) + bundles.reduce((sum, bundle) => sum + Number(bundle.paidAmountCents || 0), 0) / 100,
    events: events.map((event) => ({ ...event, ticketsSold: ticketCounts[event.id] || 0, checkedIn: checkInCounts[event.id] || 0, waitlistCount: waitlistCounts[event.id] || 0 })),
    planStats: plans.map((plan) => ({ ...plan, activeSubscribers: (plan.subscriptions || []).filter(({ status }) => status === 'ACTIVE').length })),
  }
}
