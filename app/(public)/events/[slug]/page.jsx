'use client';

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { format } from "date-fns";
import { CalendarDays, MapPin, ShieldCheck, Ticket, Share2, Clock3, Sparkles, Users, ChevronRight } from "lucide-react";

export default function EventDetailPage() {
  const { slug } = useParams();
  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      if (!slug) return;
      setLoading(true);
      try {
        const response = await fetch(`/api/events?status=PUBLISHED&limit=50`);
        const payload = await response.json();
        const match = (payload.events || []).find((item) => item.slug === slug);
        setEvent(match || null);
      } catch (error) {
        console.error(error);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [slug]);

  const cheapestTier = useMemo(() => {
    if (!event?.ticketTiers?.length) return null;
    return [...event.ticketTiers].sort((a, b) => Number(a.price) - Number(b.price))[0];
  }, [event]);

  if (loading) {
    return <div className="mx-auto max-w-5xl px-4 py-16 text-sm text-slate-500">Loading event…</div>;
  }

  if (!event) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 text-center">
        <p className="text-xl font-semibold text-slate-800">Event not found</p>
        <Link href="/events" className="mt-4 inline-block text-sm font-medium text-violet-600">Back to events</Link>
      </div>
    );
  }

  const shareLinks = [
    { label: "WhatsApp", href: `https://wa.me/?text=${encodeURIComponent(`${event.title} - ${event.venue || "NexaAfriqa"} ${window.location.href}`)}` },
    { label: "Facebook", href: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(window.location.href)}` },
    { label: "Instagram", href: "https://www.instagram.com/" },
    { label: "X", href: `https://twitter.com/intent/tweet?text=${encodeURIComponent(`${event.title} ${window.location.href}`)}` },
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 text-slate-700">
      <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
        <div className="h-64 bg-gradient-to-br from-violet-500 via-indigo-500 to-slate-900 md:h-80" />
        <div className="p-5 md:p-8">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
            <div className="space-y-4">
              <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-emerald-700">
                <Sparkles className="h-3.5 w-3.5" /> Featured event
              </span>
              <div>
                <h1 className="text-3xl font-bold text-slate-900 md:text-5xl">{event.title}</h1>
                <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-slate-500">
                  <span className="inline-flex items-center gap-1"><CalendarDays className="h-4 w-4" /> {format(new Date(event.startsAt), "dd MMM yyyy")}</span>
                  <span className="inline-flex items-center gap-1"><Clock3 className="h-4 w-4" /> {format(new Date(event.startsAt), "hh:mm a")}</span>
                  <span className="inline-flex items-center gap-1"><MapPin className="h-4 w-4" /> {event.venue || "Venue to be confirmed"}</span>
                </div>
              </div>
            </div>
            <div className="min-w-[260px] rounded-2xl border border-slate-200 bg-slate-50 p-4 shadow-sm lg:max-w-xs">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">From</p>
              <p className="mt-2 text-3xl font-bold text-slate-900">KES {Number(cheapestTier?.price || 0).toLocaleString()}</p>
              <p className="mt-1 text-sm text-slate-500">{cheapestTier?.name || "General Admission"}</p>
              <button className="mt-4 w-full rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white hover:bg-slate-800">Buy tickets</button>
            </div>
          </div>

          <div className="mt-8 grid gap-6 lg:grid-cols-[1.7fr_0.9fr]">
            <div className="space-y-6">
              <section className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
                <h2 className="text-lg font-semibold text-slate-800">About this event</h2>
                <p className="mt-3 leading-7 text-slate-600">{event.description || "A professionally hosted event with live performances, networking, and ticketed access."}</p>
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white p-5">
                <h2 className="text-lg font-semibold text-slate-800">Ticket tiers</h2>
                <div className="mt-4 space-y-3">
                  {(event.ticketTiers || []).map((tier) => (
                    <div key={tier.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3">
                      <div>
                        <p className="font-semibold text-slate-800">{tier.name}</p>
                        <p className="text-xs text-slate-500">{tier.description || "Access to event"}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-slate-900">KES {Number(tier.price).toLocaleString()}</p>
                        <p className="text-xs text-slate-500">{tier.capacity ? `${tier.capacity - (tier.soldCount || 0)} left` : "Limited availability"}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white p-5">
                <h2 className="text-lg font-semibold text-slate-800">Organizer</h2>
                <div className="mt-4 flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div>
                    <p className="font-semibold text-slate-800">NexaAfriqa Events</p>
                    <p className="text-sm text-slate-500">Verified organizer</p>
                  </div>
                  <div className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                    <ShieldCheck className="h-4 w-4" /> Verified
                  </div>
                </div>
              </section>
            </div>

            <aside className="space-y-5">
              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <div className="flex items-center gap-2 text-slate-800 font-semibold"><Ticket className="h-4 w-4" /> Event details</div>
                <ul className="mt-4 space-y-3 text-sm text-slate-600">
                  <li className="flex items-start gap-2"><MapPin className="mt-0.5 h-4 w-4 text-slate-400" /> {event.venue || "Venue TBD"}</li>
                  <li className="flex items-start gap-2"><CalendarDays className="mt-0.5 h-4 w-4 text-slate-400" /> {format(new Date(event.startsAt), "EEEE, dd MMM yyyy")}</li>
                  <li className="flex items-start gap-2"><Clock3 className="mt-0.5 h-4 w-4 text-slate-400" /> {format(new Date(event.startsAt), "hh:mm a")}</li>
                  <li className="flex items-start gap-2"><Users className="mt-0.5 h-4 w-4 text-slate-400" /> Age restrictions: 18+ / all ages depending on event</li>
                </ul>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <div className="flex items-center gap-2 text-slate-800 font-semibold"><Share2 className="h-4 w-4" /> Share</div>
                <div className="mt-4 flex flex-wrap gap-2">
                  {shareLinks.map((share) => (
                    <a key={share.label} href={share.href} target="_blank" rel="noreferrer" className="rounded-full border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:border-slate-300 hover:text-slate-800">
                      {share.label}
                    </a>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-violet-50 p-4 text-sm text-violet-800">
                <div className="flex items-center gap-2 font-semibold"><ShieldCheck className="h-4 w-4" /> Secure purchase</div>
                <p className="mt-2">M-Pesa and Pesapal checkout. Transparent fees and refund policy shown before you pay.</p>
              </div>
            </aside>
          </div>
        </div>
      </div>

      <div className="sticky bottom-0 z-20 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur md:hidden">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Tickets from</p>
            <p className="text-lg font-bold text-slate-900">KES {Number(cheapestTier?.price || 0).toLocaleString()}</p>
          </div>
          <button className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white">
            Buy tickets <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
