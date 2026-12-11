"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BarChart3, CalendarDays, Check, Copy, ExternalLink, Share2, Ticket } from "lucide-react";

function money(value) {
  return `KES ${Number(value || 0).toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function statusLabel(status) {
  return String(status || "").toLowerCase().replaceAll("_", " ");
}

function eventAssignmentStatusLabel(status) {
  return status === "PENDING" ? "awaiting event organizer approval" : statusLabel(status);
}

export default function AmbassadorDashboardPage() {
  const router = useRouter();
  const [data, setData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [eventIds, setEventIds] = useState([]);
  const [page, setPage] = useState(1);

  const load = useCallback(async (pageNumber = 1) => {
    setIsLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/ambassadors/dashboard?page=${pageNumber}`, { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) {
        if (response.status === 401) throw new Error("Please sign in to open your ambassador dashboard.");
        throw new Error(payload.error || "Unable to load your dashboard.");
      }
      setData(payload);
    } catch (loadError) {
      setError(loadError.message || "Unable to load your dashboard.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => { load(1); }, [load]);

  async function apply(event) {
    event.preventDefault();
    setNotice("");
    setError("");
    const response = await fetch("/api/ambassadors/apply", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ displayName, eventIds }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      setError(payload.error || "Unable to submit your application.");
      return;
    }
    setNotice("Application submitted. Your ambassador account and selected event links will be available after approval.");
    await load(1);
  }

  async function copyLink(link) {
    try {
      await navigator.clipboard.writeText(link);
      setNotice("Referral link copied.");
    } catch {
      setError("Could not copy the link. Select and copy it manually.");
    }
  }

  if (isLoading && !data) {
    return <main className="mx-auto max-w-6xl px-4 py-12"><p className="text-slate-600">Loading ambassador dashboard…</p></main>;
  }
  if (error && !data) {
    const needsSignIn = error.includes("Please sign in");
    return <main className="mx-auto max-w-6xl px-4 py-12"><div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-rose-800">{error}<div className="mt-4"><button onClick={() => needsSignIn ? router.push("/sign-in?redirect_url=/ambassador/dashboard") : load(1)} className="ui-button ui-button-primary">{needsSignIn ? "Sign in" : "Retry"}</button></div></div></main>;
  }
  if (!data?.profile) {
    return <main className="mx-auto max-w-3xl px-4 py-12 text-slate-700">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-600">Event tickets</p>
      <h1 className="mt-2 text-3xl font-bold text-slate-900">Become a brand ambassador</h1>
      <p className="mt-3 text-slate-600">Apply to promote approved events. Your links and any commission earnings become available after review.</p>
      {error && <p role="alert" className="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
      {notice && <p role="status" className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
      <form onSubmit={apply} className="mt-8 space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <label className="ui-label">Display name
          <input required minLength={2} maxLength={80} className="ui-input mt-2" value={displayName} onChange={(event) => setDisplayName(event.target.value)} />
        </label>
        <fieldset>
          <legend className="font-semibold text-slate-900">Events you would like to promote (optional)</legend>
          <div className="mt-3 max-h-72 space-y-2 overflow-y-auto rounded-xl border border-slate-200 p-3">
            {data.applicantEvents?.length ? data.applicantEvents.map((event) => (
              <label key={event.id} className="flex cursor-pointer items-start gap-3 rounded-lg p-2 hover:bg-slate-50">
                <input type="checkbox" checked={eventIds.includes(event.id)} onChange={(input) => setEventIds((current) => input.target.checked ? [...current, event.id] : current.filter((id) => id !== event.id))} />
                <span><span className="block font-medium text-slate-900">{event.title}</span><span className="text-sm text-slate-500">{new Date(event.startsAt).toLocaleDateString()} · {event.venue || "Venue to be announced"}</span></span>
              </label>
            )) : <p className="text-sm text-slate-500">No upcoming events are open for ambassador requests right now.</p>}
          </div>
        </fieldset>
        <button className="ui-button ui-button-primary">Submit application</button>
      </form>
    </main>;
  }

  const { profile, summary, perEvent = [], commissions } = data;
  const stats = [
    ["Referral clicks", summary.clicks, Share2],
    ["Paid tickets", summary.ticketsSold, Ticket],
    ["Pending", money(summary.pending), BarChart3],
    ["Approved", money(summary.approved), Check],
    ["Paid", money(summary.paid), Check],
  ];
  return <main className="mx-auto max-w-6xl px-4 py-10 text-slate-700">
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div><p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-600">Ambassador workspace</p><h1 className="mt-2 text-3xl font-bold text-slate-900">Welcome, {profile.displayName}</h1><p className="mt-2 text-slate-600">Your account is {statusLabel(profile.status)}. Commission rate: {profile.commissionRate}%.</p></div>
      <Link href="/events" className="ui-button ui-button-secondary">Explore events <ExternalLink className="h-4 w-4" /></Link>
    </div>
    {error && <p role="alert" className="mt-5 rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
    {notice && <p role="status" className="mt-5 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
    <section className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
      {stats.map(([label, value, Icon]) => <article key={label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><div className="flex items-center justify-between text-xs uppercase tracking-wider text-slate-500"><span>{label}</span><Icon className="h-4 w-4 text-violet-600" /></div><p className="mt-3 text-xl font-bold text-slate-900">{value}</p></article>)}
    </section>
    <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex items-center gap-2"><CalendarDays className="h-5 w-5 text-violet-600" /><h2 className="text-lg font-bold text-slate-900">Event links</h2></div>
      <p className="mt-1 text-sm text-slate-500">Admin approval activates your account; each event organizer must also approve its link before you can share it and earn commission. Buyer personal details are never shown here.</p>
      <div className="mt-4 space-y-3">
        {profile.eventAssignments.map((assignment) => (
          <article key={assignment.id} className="rounded-xl border border-slate-200 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-semibold text-slate-900">{assignment.event.title}</h3><p className="mt-1 text-sm text-slate-500">{eventAssignmentStatusLabel(assignment.status)} · {assignment.commissionRate ?? profile.commissionRate}% rate · {assignment.clicks} clicks</p></div>
              {assignment.status === "ACTIVE" && profile.status === "ACTIVE" && <div className="flex gap-2"><button onClick={() => copyLink(assignment.referralLink)} className="ui-button ui-button-secondary"><Copy className="h-4 w-4" />Copy link</button><a className="ui-button ui-button-primary" href={`https://wa.me/?text=${encodeURIComponent(`Get your ticket for ${assignment.event.title}: ${assignment.referralLink}`)}`} target="_blank" rel="noreferrer"><Share2 className="h-4 w-4" />Share on WhatsApp</a></div>}
            </div>
            {assignment.status === "ACTIVE" && profile.status === "ACTIVE" && <p className="mt-3 break-all rounded-lg bg-slate-50 p-2 text-xs text-slate-600">{assignment.referralLink}</p>}
          </article>
        ))}
        {!profile.eventAssignments.length && <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">No event assignments yet. Request events in the application panel below.</p>}
      </div>
    </section>
    <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="text-lg font-bold text-slate-900">Per-event performance</h2>
      <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[620px] text-left text-sm"><thead className="border-b text-xs uppercase tracking-wider text-slate-500"><tr><th className="py-3">Event</th><th>Clicks</th><th>Paid tickets</th><th>Orders</th><th>Pending</th><th>Approved</th><th>Paid</th></tr></thead><tbody>{perEvent.map((event) => <tr key={event.eventId} className="border-b border-slate-100"><td className="py-3 font-medium text-slate-900">{event.title}</td><td>{event.clicks}</td><td>{event.ticketsSold}</td><td>{event.orderCount}</td><td>{money(event.earnings.PENDING)}</td><td>{money(event.earnings.APPROVED)}</td><td>{money(event.earnings.PAID)}</td></tr>)}{!perEvent.length && <tr><td colSpan="7" className="py-6 text-center text-slate-500">No paid ticket orders attributed yet.</td></tr>}</tbody></table></div>
    </section>
    <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="text-lg font-bold text-slate-900">Commission history</h2>
      <div className="mt-4 space-y-2">{commissions.items.map((item) => <article key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-3"><div><p className="font-semibold text-slate-900">{item.event.title}</p><p className="text-xs text-slate-500">{item.ticketCount} tickets · {new Date(item.createdAt).toLocaleDateString()} · {statusLabel(item.status)}</p></div><div className="text-right"><p className="font-bold text-slate-900">{money(item.amount)}</p>{item.paidReference && <p className="text-xs text-slate-500">Ref: {item.paidReference}</p>}</div></article>)}
        {!commissions.items.length && <p className="py-4 text-sm text-slate-500">No commission entries yet.</p>}
      </div>
      {commissions.total > commissions.pageSize && <div className="mt-4 flex items-center justify-between"><button disabled={page <= 1} onClick={() => { const next = page - 1; setPage(next); load(next); }} className="ui-button ui-button-secondary">Previous</button><span className="text-sm text-slate-500">Page {page}</span><button disabled={!commissions.hasMore} onClick={() => { const next = page + 1; setPage(next); load(next); }} className="ui-button ui-button-secondary">Next</button></div>}
    </section>
    {data.applicantEvents?.length > 0 && profile.status === "ACTIVE" && <details className="mt-8 rounded-2xl border border-slate-200 bg-white p-5"><summary className="cursor-pointer font-semibold text-slate-900">Request approval for another event</summary><form onSubmit={async (event) => { event.preventDefault(); setError(""); const response = await fetch("/api/ambassadors/apply", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ eventIds }) }); const payload = await response.json().catch(() => ({})); setNotice(response.ok ? "Event request submitted." : payload.error || "Unable to request events."); if (response.ok) await load(); }} className="mt-4 space-y-3"><div className="grid gap-2 sm:grid-cols-2">{data.applicantEvents.map((event) => <label key={event.id} className="flex items-center gap-2 rounded-lg bg-slate-50 p-3 text-sm"><input type="checkbox" checked={eventIds.includes(event.id)} onChange={(input) => setEventIds((current) => input.target.checked ? [...current, event.id] : current.filter((id) => id !== event.id))} />{event.title}</label>)}</div><button className="ui-button ui-button-primary">Request selected events</button></form></details>}
  </main>;
}
