'use client'

import Image from "next/image";
import { useEffect, useState } from "react";
import Loading from "@/components/Loading";
import PageTitle from "@/components/PageTitle";
import { CalendarDaysIcon, DownloadIcon, TicketIcon, SparklesIcon } from "lucide-react";

export default function AccessPage() {
  const [data, setData] = useState({ grants: [], tickets: [], subscriptions: [] });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const res = await fetch("/api/user/access");
        const payload = await res.json();
        if (res.ok) {
          setData({
            grants: payload.grants || [],
            tickets: payload.tickets || [],
            subscriptions: payload.subscriptions || [],
          });
        }
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  if (loading) return <Loading />;

  return (
    <div className="min-h-[70vh] px-4 sm:px-6 py-10">
      <div className="mx-auto max-w-6xl">
        <PageTitle heading="My Access" text="Your purchased events, subscriptions, and digital content live here." linkText="Go to home" />

        <div className="mt-8 grid gap-4 md:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs uppercase tracking-wider text-slate-400">Access grants</p>
            <p className="mt-2 text-2xl font-semibold text-slate-800">{data.grants.length}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs uppercase tracking-wider text-slate-400">Event tickets</p>
            <p className="mt-2 text-2xl font-semibold text-slate-800">{data.tickets.length}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs uppercase tracking-wider text-slate-400">Subscriptions</p>
            <p className="mt-2 text-2xl font-semibold text-slate-800">{data.subscriptions.length}</p>
          </div>
        </div>

        <div className="mt-8 space-y-6">
          {data.tickets.length > 0 && (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center gap-2">
                <TicketIcon className="text-violet-600" size={18} />
                <h2 className="text-lg font-semibold text-slate-800">Event tickets</h2>
              </div>
              <div className="mt-4 space-y-3">
                {data.tickets.map((ticket) => (
                  <div key={ticket.id} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="font-semibold text-slate-800">{ticket.event?.title || "Event ticket"}</p>
                        <p className="text-sm text-slate-500">{ticket.event?.venue || "Venue pending"}</p>
                      </div>
                      <div className="text-sm text-slate-600">
                        <p className="font-medium">Code: {ticket.ticketCode}</p>
                        <p>{ticket.status}</p>
                      </div>
                    </div>
                    {ticket.qrCode && (
                      <div className="mt-3 rounded-lg border border-dashed border-slate-300 bg-white p-3">
                        <Image src={ticket.qrCode} alt="QR code" width={96} height={96} className="rounded" />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {data.grants.length > 0 && (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center gap-2">
                <DownloadIcon className="text-blue-600" size={18} />
                <h2 className="text-lg font-semibold text-slate-800">Your digital and event access</h2>
              </div>
              <div className="mt-4 space-y-3">
                {data.grants.map((grant) => (
                  <div key={grant.id} className="rounded-xl border border-slate-200 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="font-semibold text-slate-800">{grant.product?.name || "Purchased item"}</p>
                        <p className="text-sm text-slate-500">{grant.entitlementType} • access limit {grant.accessLimit || 1}</p>
                      </div>
                      <div className="text-sm text-slate-600">
                        {grant.expiresAt ? <p>Expires {new Date(grant.expiresAt).toLocaleString()}</p> : <p>Access doesn’t expire</p>}
                      </div>
                    </div>
                    {grant.product?.downloadUrl ? (
                      <a href={grant.product.downloadUrl} target="_blank" rel="noreferrer" download className="mt-3 inline-flex items-center gap-2 text-sm font-medium text-slate-700">
                        <DownloadIcon size={14} /> Open download
                      </a>
                    ) : null}
                  </div>
                ))}
              </div>
            </section>
          )}

          {data.subscriptions.length > 0 && (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center gap-2">
                <SparklesIcon className="text-emerald-600" size={18} />
                <h2 className="text-lg font-semibold text-slate-800">Subscriptions</h2>
              </div>
              <div className="mt-4 space-y-3">
                {data.subscriptions.map((subscription) => (
                  <div key={subscription.id} className="rounded-xl border border-slate-200 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="font-semibold text-slate-800">{subscription.plan?.name || "Subscription"}</p>
                        <p className="text-sm text-slate-500">{subscription.status} • {subscription.plan?.interval || "month"}</p>
                      </div>
                      <div className="text-sm text-slate-600">
                        <p>Renews {subscription.plan?.trialDays ? `${subscription.plan.trialDays} day trial` : "automatically"}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
