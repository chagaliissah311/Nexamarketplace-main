'use client'

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import Loading from "@/components/Loading";
import PageTitle from "@/components/PageTitle";
import TicketDownloadButton from "@/components/TicketDownloadButton";
import { CalendarDaysIcon, DownloadIcon, ExternalLinkIcon, TicketIcon, SparklesIcon, MailIcon, SendIcon } from "lucide-react";

const statusStyles = {
  ACTIVE: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200",
  USED: "bg-slate-200 text-slate-700 ring-1 ring-slate-300",
  CANCELLED: "bg-rose-50 text-rose-700 ring-1 ring-rose-200",
  PENDING: "bg-amber-50 text-amber-700 ring-1 ring-amber-200",
  DEFAULT: "bg-violet-50 text-violet-700 ring-1 ring-violet-200",
};

function formatEventDate(dateString) {
  if (!dateString) return "Date pending";
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return "Date pending";
  return new Intl.DateTimeFormat("en-KE", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function AccessPage() {
  const [data, setData] = useState({ grants: [], tickets: [], subscriptions: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [purchaseMessage, setPurchaseMessage] = useState("");

  async function ticketAction(ticketCode, action, extra = {}) {
    const response = await fetch(`/api/tickets/${ticketCode}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, ...extra }) });
    const payload = await response.json();
    if (!response.ok) return window.alert(payload.error || "Ticket action failed");
    window.alert(action === "resend" ? "Ticket email queued." : "Ticket transferred successfully.");
    if (action === "transfer") window.location.reload();
  }

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const orderIds = query.getAll("orderId");
    const followPurchase = ["pending", "processing", "success"].includes(query.get("payment"));
    const controller = new AbortController();
    let timer;
    let attempts = 0;
    async function load() {
      try {
        let paid = query.get("payment") === "success";
        let stopped = false;
        if (followPurchase && orderIds.length) {
          const response = await fetch("/api/user/orders?limit=100", { cache: "no-store", signal: controller.signal });
          if (!response.ok) throw new Error("Unable to check payment. Please refresh to try again.");
          const { orders = [] } = await response.json();
          const current = orders.filter((order) => orderIds.includes(order.id));
          paid = current.length === orderIds.length && current.every((order) => order.isPaid);
          stopped = current.some((order) => ["CANCELLED", "EXPIRED", "REFUNDED", "DISPUTED", "REQUIRES_REVIEW"].includes(order.status));
        }
        const res = await fetch("/api/user/access", { cache: "no-store", signal: controller.signal });
        const payload = await res.json();
        if (controller.signal.aborted) return;
        if (res.ok) {
          setError("");
          setData({
            grants: payload.grants || [],
            tickets: payload.tickets || [],
            subscriptions: payload.subscriptions || [],
          });
          const issued = orderIds.length > 0 && orderIds.every((id) => (payload.tickets || []).some((ticket) => ticket.orderId === id));
          if (followPurchase && !issued) {
            attempts += 1;
            if (stopped) setPurchaseMessage("This payment needs attention. Check your order for details.");
            else if (attempts >= 24) setPurchaseMessage("Your ticket is not available yet. Refresh shortly or check your payment in Orders.");
            else {
              setPurchaseMessage(paid ? "Payment confirmed. Your ticket is being prepared." : "Waiting for payment confirmation. Complete the payment on your phone.");
              timer = setTimeout(load, 5000);
            }
          } else if (issued) setPurchaseMessage("Your ticket is ready below.");
        } else {
          setError(payload.error || "We could not load your purchased access.");
        }
      } catch (error) {
        if (error.name !== "AbortError") setError(error.message || "We could not load your purchased access.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    load();
    return () => { controller.abort(); clearTimeout(timer); };
  }, []);

  if (loading) return <Loading />;

  return (
    <div className="min-h-[70vh] px-4 sm:px-6 py-10">
      <div className="mx-auto max-w-6xl">
        <PageTitle heading="My Access" text="Your purchased events, subscriptions, and digital content live here." linkText="Go to home" />
        {purchaseMessage && <div role="status" className="mt-6 rounded-xl bg-violet-50 p-4 text-sm text-violet-800">{purchaseMessage} <Link href="/orders" className="font-semibold underline">View orders</Link></div>}

        {error ? (
          <div role="alert" className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
            <span>{error}</span>
            <button type="button" onClick={() => window.location.reload()} className="font-semibold underline">Try again</button>
          </div>
        ) : null}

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

              <div className="mt-4 grid gap-4 xl:grid-cols-2">
                {data.tickets.map((ticket) => {
                  const event = ticket.event || {};
                  const statusKey = ticket.status || "DEFAULT";
                  const badgeClass = statusStyles[statusKey] || statusStyles.DEFAULT;

                  return (
                    <div key={ticket.id} className="rounded-2xl border border-slate-200 bg-slate-50 p-4 shadow-sm">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="font-semibold text-slate-800">{event.title || "Event ticket"}</p>
                          <p className="text-sm text-slate-500">{event.venue || "Venue pending"}</p>
                        </div>
                        <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${badgeClass}`}>
                          {String(ticket.status || "Active").toUpperCase()}
                        </span>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                        <div className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 ring-1 ring-slate-200">
                          <CalendarDaysIcon size={12} />
                          {formatEventDate(event.startsAt)}
                        </div>
                        <div className="rounded-full bg-white px-2.5 py-1 ring-1 ring-slate-200">
                          Code: {ticket.ticketCode}
                        </div>
                      </div>

                      <div className="mt-4 grid gap-4 rounded-xl border border-dashed border-slate-300 bg-white p-3 sm:grid-cols-[120px_1fr] sm:items-center">
                        {ticket.qrCode ? (
                          <div className="flex items-center justify-center rounded-lg bg-white p-2 ring-1 ring-slate-200">
                            <Image src={ticket.qrCode} alt="QR code for event ticket" width={110} height={110} className="rounded-md" />
                          </div>
                        ) : null}

                        <div className="space-y-2">
                          <p className="text-sm text-slate-500">Ticket info</p>
                          <p className="text-base font-semibold text-slate-800">{ticket.ticketCode}</p>
                          <p className="text-sm text-slate-600">{ticket.tier?.name || "General Admission"} · {ticket.attendeeName || "Ticket holder"}</p>
                          <p className="text-sm text-slate-600">Entry approved for {event.title || "this event"}</p>
                          {event.slug ? (
                            <Link href={`/events/${event.slug}`} className="inline-flex items-center gap-1 text-sm font-medium text-violet-700 hover:underline">
                              View event <ExternalLinkIcon size={13} />
                            </Link>
                          ) : null}
                          {ticket.qrCode ? (
                            <a
                              href={ticket.qrCode}
                              target="_blank"
                              rel="noreferrer"
                              download={`ticket-${ticket.ticketCode}.png`}
                              className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 hover:text-slate-900"
                            >
                              <DownloadIcon size={14} /> Download QR
                            </a>
                          ) : null}
                          <div className="flex flex-wrap gap-3 pt-1">
                            <TicketDownloadButton ticketCode={ticket.ticketCode} />
                            <a href={`/api/tickets/${ticket.ticketCode}?format=calendar`} className="inline-flex items-center gap-1 text-sm font-medium text-violet-700"><CalendarDaysIcon size={14} /> Add to calendar</a>
                            <button onClick={() => ticketAction(ticket.ticketCode, "resend")} className="inline-flex items-center gap-1 text-sm font-medium text-violet-700"><MailIcon size={14} /> Resend</button>
                            {ticket.status === "ACTIVE" && <button onClick={() => { const email = window.prompt("Recipient's NexaAfriqa account email"); if (email) ticketAction(ticket.ticketCode, "transfer", { email }); }} className="inline-flex items-center gap-1 text-sm font-medium text-violet-700"><SendIcon size={14} /> Transfer</button>}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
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

          {data.grants.length === 0 && data.tickets.length === 0 && data.subscriptions.length === 0 && (
            <section className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center shadow-sm">
              <TicketIcon className="mx-auto text-slate-400" size={32} />
              <h2 className="mt-3 text-lg font-semibold text-slate-700">No access items yet</h2>
              <p className="mt-2 text-sm text-slate-500">Your purchased tickets, subscriptions, and digital access will appear here after checkout.</p>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

export default AccessPage;
