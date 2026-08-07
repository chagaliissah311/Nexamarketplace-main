'use client';

import { useEffect, useState } from 'react';
import { CalendarDaysIcon, CheckCircle2Icon, CircleDollarSignIcon, TicketIcon, UsersIcon } from 'lucide-react';

export default function EntertainmentAnalytics() {
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const response = await fetch('/api/admin/entertainment-analytics');
        const data = await response.json();
        if (response.ok) {
          setAnalytics(data);
        }
      } finally {
        setLoading(false);
      }
    }

    load();
  }, []);

  if (loading) {
    return <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">Loading entertainment analytics…</div>;
  }

  if (!analytics) {
    return null;
  }

  return (
    <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Entertainment analytics</h2>
          <p className="text-sm text-slate-600">Event attendance, ticket revenue, waitlists, and subscription health.</p>
        </div>
      </div>

      <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex items-center gap-2 text-slate-600"><CalendarDaysIcon size={16} /> Events</div>
          <p className="mt-3 text-2xl font-semibold text-slate-900">{analytics.totalEvents}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex items-center gap-2 text-slate-600"><TicketIcon size={16} /> Tickets issued</div>
          <p className="mt-3 text-2xl font-semibold text-slate-900">{analytics.totalTicketsIssued}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex items-center gap-2 text-slate-600"><CheckCircle2Icon size={16} /> Checked in</div>
          <p className="mt-3 text-2xl font-semibold text-slate-900">{analytics.totalCheckedIn}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex items-center gap-2 text-slate-600"><CircleDollarSignIcon size={16} /> Ticket revenue</div>
          <p className="mt-3 text-2xl font-semibold text-slate-900">Ksh {Number(analytics.totalRevenueFromTickets || 0).toLocaleString()}</p>
        </div>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 p-4">
          <h3 className="text-base font-semibold text-slate-900">Event performance</h3>
          <div className="mt-4 space-y-3">
            {analytics.events?.length ? analytics.events.map((event) => (
              <div key={event.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-slate-800">{event.title}</p>
                    <p className="text-sm text-slate-500">{event.venue || 'Venue pending'}</p>
                  </div>
                  <div className="text-right text-sm text-slate-600">
                    <p>{event.ticketsSold} sold</p>
                    <p>{event.checkedIn} checked in</p>
                  </div>
                </div>
                {event.waitlistCount ? <p className="mt-2 text-sm text-amber-700">{event.waitlistCount} waitlisted</p> : null}
              </div>
            )) : <p className="text-sm text-slate-500">No event data yet.</p>}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 p-4">
          <h3 className="text-base font-semibold text-slate-900">Subscription plans</h3>
          <div className="mt-4 space-y-3">
            {analytics.planStats?.length ? analytics.planStats.map((plan) => (
              <div key={plan.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-slate-800">{plan.name}</p>
                    <p className="text-sm text-slate-500">{plan.interval} • Ksh {Number(plan.price || 0).toLocaleString()}</p>
                  </div>
                  <div className="rounded-full bg-emerald-100 px-3 py-1 text-sm font-medium text-emerald-700">
                    {plan.activeSubscribers} active
                  </div>
                </div>
              </div>
            )) : <p className="text-sm text-slate-500">No subscription plans yet.</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
