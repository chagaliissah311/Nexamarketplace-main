"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Loading from "@/components/Loading";
import { format } from "date-fns";

export default function EventsPage() {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/events")
      .then((r) => r.json())
      .then((data) => setEvents(data.events || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <Loading />;

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <h1 className="text-3xl font-bold text-slate-800 mb-2">Upcoming Events</h1>
      <p className="text-gray-500 mb-8">Browse and book tickets for live events.</p>

      {events.length === 0 ? (
        <div className="text-center py-20 text-gray-400">
          <p className="text-2xl font-medium">No upcoming events</p>
          <p className="mt-2">Check back soon!</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {events.map((evt) => (
            <div key={evt.id} className="bg-white rounded-xl border border-gray-200 shadow-sm hover:shadow-md transition overflow-hidden">
              <div className="p-5">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold uppercase text-green-600 bg-green-50 px-2 py-0.5 rounded-full">Sponsored</span>
                  <span className="text-xs text-gray-400">{evt._count?.tickets || 0} tickets sold</span>
                </div>
                <h3 className="font-semibold text-lg text-slate-800">{evt.title}</h3>
                {evt.venue && <p className="text-sm text-gray-500 mt-1">{evt.venue}</p>}
                {evt.description && <p className="text-sm text-gray-400 mt-2 line-clamp-2">{evt.description}</p>}

                <div className="mt-3 text-sm text-gray-500 space-y-1">
                  <p>Starts: {evt.startsAt ? format(new Date(evt.startsAt), "dd MMM yyyy · hh:mm a") : "TBD"}</p>
                  {evt.endsAt && <p>Ends: {format(new Date(evt.endsAt), "dd MMM yyyy · hh:mm a")}</p>}
                </div>

                {evt.ticketTiers?.length > 0 && (
                  <div className="mt-4 space-y-2 border-t pt-3">
                    <p className="text-xs font-medium text-slate-600">Tickets</p>
                    {evt.ticketTiers.map((tier) => (
                      <div key={tier.id} className="flex justify-between text-sm">
                        <span>{tier.name}</span>
                        <span className="font-semibold">
                          KES {Number(tier.price).toLocaleString()}
                          {tier.capacity && tier.soldCount !== undefined && (
                            <span className="text-xs text-gray-400 ml-1">({tier.soldCount}/{tier.capacity})</span>
                          )}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <Link href={`/events/${evt.slug}`} className="mt-5 inline-flex w-full items-center justify-center rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800">
                  View event
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}