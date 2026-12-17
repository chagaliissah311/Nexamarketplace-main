"use client";

import { useCallback, useEffect, useState } from "react";
import { Copy, RefreshCw, UserPlus } from "lucide-react";

export default function AdminContestantsPage() {
  const [events, setEvents] = useState([]);
  const [eventId, setEventId] = useState("");
  const [contestants, setContestants] = useState([]);
  const [form, setForm] = useState({ name: "", email: "", phone: "" });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/contestants${eventId ? `?eventId=${encodeURIComponent(eventId)}` : ""}`, { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Unable to load contestants.");
      setEvents(payload.events || []);
      setContestants(payload.contestants || []);
      if (!eventId && payload.events?.[0]) setEventId(payload.events[0].id);
    } catch (loadError) {
      setError(loadError.message || "Unable to load contestants.");
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => { load(); }, [load]);

  async function addContestant(event) {
    event.preventDefault();
    if (!eventId) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/admin/contestants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, eventId }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Unable to add contestant.");
      setForm({ name: "", email: "", phone: "" });
      setMessage(`${payload.contestant.name} added with code ${payload.contestant.referralCode}.`);
      await load();
    } catch (saveError) {
      setError(saveError.message || "Unable to add contestant.");
    } finally {
      setSaving(false);
    }
  }

  async function updateContestant(contestant, action) {
    if (action === "regenerate-code" && !window.confirm(`Replace ${contestant.referralCode}? Existing order attribution will remain unchanged.`)) return;
    setError("");
    setMessage("");
    const response = await fetch("/api/admin/contestants", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action,
        eventId,
        contestantId: contestant.id,
        ...(action === "status" ? { isActive: !contestant.isActive } : {}),
      }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      setError(payload.error || "Unable to update contestant.");
      return;
    }
    setMessage(action === "status" ? "Contestant status updated." : `New code generated: ${payload.contestant.referralCode}`);
    await load();
  }

  async function copyReferralLink(contestant) {
    const event = events.find((item) => item.id === eventId);
    if (!event) return;
    const link = `${window.location.origin}/events/${encodeURIComponent(event.slug)}?ref=${encodeURIComponent(contestant.referralCode)}`;
    try {
      await navigator.clipboard.writeText(link);
      setMessage("Referral link copied.");
    } catch {
      setError("Unable to copy the link. Copy the code and build the event link manually.");
    }
  }

  return <main className="mx-auto max-w-7xl px-4 py-10 text-slate-700">
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-600">Administration</p>
        <h1 className="mt-2 text-3xl font-bold text-slate-900">Contestant referrals</h1>
        <p className="mt-2 text-sm text-slate-500">Assign event-specific codes and track paid ticket sales.</p>
      </div>
      <button onClick={load} className="ui-button ui-button-secondary"><RefreshCw className="h-4 w-4" />Refresh</button>
    </div>

    {error && <p role="alert" className="mt-5 rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
    {message && <p role="status" className="mt-5 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}

    <section className="mt-6 flex flex-wrap items-end gap-3 border-b border-slate-200 pb-5">
      <label className="ui-label">Event
        <select className="ui-input mt-1 min-w-64" value={eventId} onChange={(input) => setEventId(input.target.value)}>
          <option value="">Select an event</option>
          {events.map((event) => <option key={event.id} value={event.id}>{event.title}</option>)}
        </select>
      </label>
    </section>

    {eventId && <form onSubmit={addContestant} className="mt-6 border-b border-slate-200 pb-6">
      <h2 className="font-semibold text-slate-900">Add contestant</h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <input className="ui-input" aria-label="Contestant name" autoComplete="name" required maxLength={160} placeholder="Full name" value={form.name} onChange={(input) => setForm({ ...form, name: input.target.value })} />
        <input className="ui-input" aria-label="Contestant email" autoComplete="email" required type="email" maxLength={320} placeholder="Email address" value={form.email} onChange={(input) => setForm({ ...form, email: input.target.value })} />
        <input className="ui-input" aria-label="Contestant phone" autoComplete="tel" maxLength={40} placeholder="Phone (optional)" value={form.phone} onChange={(input) => setForm({ ...form, phone: input.target.value })} />
        <button disabled={saving} className="ui-button ui-button-primary"><UserPlus className="h-4 w-4" />{saving ? "Adding…" : "Add and generate code"}</button>
      </div>
    </form>}

    {loading ? <p className="mt-6 text-sm text-slate-500">Loading contestants…</p> : eventId ? <section className="mt-6 overflow-x-auto">
      <table className="min-w-full text-left text-sm">
        <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="p-3">Contestant</th><th className="p-3">Referral code</th><th className="p-3">Paid tickets</th><th className="p-3">Free tickets</th><th className="p-3">Total issued</th><th className="p-3">Orders</th><th className="p-3">Status</th><th className="p-3">Actions</th></tr></thead>
        <tbody>{contestants.map((contestant) => <tr key={contestant.id} className="border-b border-slate-100 align-middle">
          <td className="p-3"><p className="font-semibold text-slate-900">{contestant.name}</p><p className="text-slate-500">{contestant.email}{contestant.phone ? ` · ${contestant.phone}` : ""}</p></td>
          <td className="p-3 font-mono font-semibold">{contestant.referralCode}</td>
          <td className="p-3 font-semibold">{contestant.paidTicketCount}</td>
          <td className="p-3">{contestant.freeTicketCount}</td>
          <td className="p-3">{contestant.issuedTicketCount}</td>
          <td className="p-3">{contestant.orderCount}</td>
          <td className="p-3">{contestant.isActive ? "Active" : "Inactive"}</td>
          <td className="p-3"><div className="flex flex-wrap gap-2">
            <button onClick={() => copyReferralLink(contestant)} className="ui-button ui-button-secondary"><Copy className="h-4 w-4" />Copy link</button>
            <button onClick={() => updateContestant(contestant, "regenerate-code")} className="ui-button ui-button-secondary">Regenerate</button>
            <button onClick={() => updateContestant(contestant, "status")} className="ui-button ui-button-secondary">{contestant.isActive ? "Deactivate" : "Activate"}</button>
          </div></td>
        </tr>)}
        {!contestants.length && <tr><td colSpan="8" className="p-8 text-center text-slate-500">No contestants have been added to this event.</td></tr>}
        </tbody>
      </table>
      <p className="mt-3 text-xs text-slate-500">Paid tickets exclude free tickets and cancelled/refunded tickets. Orders count only paid, non-refunded orders.</p>
    </section> : <p className="mt-6 text-sm text-slate-500">No ticket-enabled events are available.</p>}
  </main>;
}
