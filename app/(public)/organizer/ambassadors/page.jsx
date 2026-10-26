"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Download, RefreshCw } from "lucide-react";

function money(value) {
  return `KES ${Number(value || 0).toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default function OrganizerAmbassadorsPage() {
  const [events, setEvents] = useState([]);
  const [eventId, setEventId] = useState("");
  const [report, setReport] = useState(null);
  const [status, setStatus] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [isLoading, setIsLoading] = useState(true);

  const loadEvents = useCallback(async () => {
    setError("");
    try {
      const response = await fetch("/api/organizer/ambassadors", { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Unable to load your events");
      setEvents(payload.events || []);
      if (payload.events?.length) setEventId((current) => current || payload.events[0].id);
    } catch (loadError) {
      setError(loadError.message || "Unable to load your events");
      setIsLoading(false);
    }
  }, []);

  const loadReport = useCallback(async (selectedEventId = eventId, selectedPage = page, selectedStatus = status) => {
    if (!selectedEventId) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ eventId: selectedEventId, page: String(selectedPage) });
      if (selectedStatus) params.set("status", selectedStatus);
      if (startDate) params.set("startDate", startDate);
      if (endDate) params.set("endDate", endDate);
      const response = await fetch(`/api/organizer/ambassadors?${params}`, { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Unable to load the event report");
      setReport(payload);
    } catch (loadError) {
      setError(loadError.message || "Unable to load the event report");
    } finally {
      setIsLoading(false);
    }
  }, [eventId, page, status, startDate, endDate]);

  useEffect(() => { loadEvents(); }, [loadEvents]);
  useEffect(() => { if (eventId) loadReport(eventId, page, status); }, [eventId, page, status, loadReport]);

  async function updateAssignment(assignment) {
    const statusValue = assignment.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
    const rateInput = window.prompt("Event commission rate (%)", String(assignment.commissionRate ?? 10));
    if (rateInput === null) return;
    const commissionRate = Number(rateInput);
    if (!Number.isFinite(commissionRate) || commissionRate < 0 || commissionRate > 100) {
      setError("Enter a commission rate between 0 and 100.");
      return;
    }
    setError("");
    setNotice("");
    const response = await fetch("/api/organizer/ambassadors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ eventId, ambassadorId: assignment.ambassadorId, status: statusValue, commissionRate }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      setError(payload.error || "Unable to update this event assignment.");
      return;
    }
    setNotice(`Ambassador assignment ${statusValue.toLowerCase()}.`);
    await loadReport(eventId, page, status);
  }

  const selectedEvent = events.find((event) => event.id === eventId);
  const exportUrl = eventId
    ? `/api/organizer/ambassadors?${new URLSearchParams({
      eventId,
      format: "csv",
      ...(status ? { status } : {}),
      ...(startDate ? { startDate } : {}),
      ...(endDate ? { endDate } : {}),
    })}`
    : "#";

  return <main className="mx-auto max-w-7xl px-4 py-10 text-slate-700">
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div><p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-600">Organizer workspace</p><h1 className="mt-2 text-3xl font-bold text-slate-900">Event ambassadors</h1><p className="mt-2 text-sm text-slate-500">Review event requests and see ticket and commission totals without buyer contact details.</p></div>
      <Link href="/organizer/dashboard" className="ui-button ui-button-secondary">Organizer dashboard</Link>
    </div>
    {error && <p role="alert" className="mt-5 rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
    {notice && <p role="status" className="mt-5 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
    <section className="mt-6 flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4">
      <label className="ui-label min-w-64 flex-1">Event<select className="ui-input mt-1" value={eventId} onChange={(event) => { setPage(1); setEventId(event.target.value); }}><option value="">Select an event</option>{events.map((event) => <option key={event.id} value={event.id}>{event.title}</option>)}</select></label>
      <label className="ui-label">Commission status<select className="ui-input mt-1" value={status} onChange={(event) => { setPage(1); setStatus(event.target.value); }}><option value="">All statuses</option>{["PENDING", "APPROVED", "PAID", "REVERSED"].map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
      <label className="ui-label">From<input type="date" className="ui-input mt-1" value={startDate} onChange={(event) => { setPage(1); setStartDate(event.target.value); }} /></label>
      <label className="ui-label">To (exclusive)<input type="date" className="ui-input mt-1" value={endDate} onChange={(event) => { setPage(1); setEndDate(event.target.value); }} /></label>
      <a href={exportUrl} className={`ui-button ui-button-secondary ${eventId ? "" : "pointer-events-none opacity-50"}`}><Download className="h-4 w-4" />Export CSV</a>
      <button onClick={() => loadReport()} className="ui-button ui-button-secondary"><RefreshCw className="h-4 w-4" />Refresh</button>
    </section>
    {isLoading && <p className="mt-5 text-sm text-slate-500">Loading report…</p>}
    {report && <section className="mt-6 space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="text-xl font-bold text-slate-900">{selectedEvent?.title || report.event.title}</h2><p className="mt-1 text-sm text-slate-500">Approve or suspend event-specific participation and set its rate. The ambassador account must be globally active before an event assignment can be approved.</p>
        <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="border-b text-xs uppercase tracking-wider text-slate-500"><tr><th className="py-3">Ambassador</th><th>Referral code</th><th>Account</th><th>Assignment</th><th>Rate</th><th>Clicks</th><th>Paid tickets</th><th>Pending / approved / paid</th><th></th></tr></thead><tbody>{report.assignments.map((assignment) => {
          const earnings = assignment.commissions || {};
          const totals = ["PENDING", "APPROVED", "PAID"].map((key) => money(earnings[key]?.commissionAmount));
          const tickets = ["PENDING", "APPROVED", "PAID"].reduce((sum, key) => sum + Number(earnings[key]?.ticketCount || 0), 0);
          return <tr key={assignment.id} className="border-b border-slate-100"><td className="py-3 font-semibold text-slate-900">{assignment.displayName}</td><td>{assignment.referralCode}</td><td>{assignment.ambassadorStatus}</td><td>{assignment.status}</td><td>{assignment.commissionRate ?? "default"}%</td><td>{assignment.clicks}</td><td>{tickets}</td><td className="text-xs">{totals.join(" / ")}</td><td><button onClick={() => updateAssignment(assignment)} className="ui-button ui-button-secondary">{assignment.status === "ACTIVE" ? "Suspend" : "Approve"}</button></td></tr>;
        })}{!report.assignments.length && <tr><td colSpan="9" className="py-6 text-center text-slate-500">No ambassador requests for this event yet.</td></tr>}</tbody></table></div>
      </div>
      <div className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="text-lg font-bold text-slate-900">Commission ledger</h2><div className="mt-4 space-y-2">{report.commissions.items.map((commission) => <article key={commission.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-3"><div><p className="font-semibold text-slate-900">{commission.ambassadorName}</p><p className="text-xs text-slate-500">{commission.referralCode} · {commission.ticketCount} tickets · {commission.status}</p></div><div className="text-right"><p className="font-bold text-slate-900">{money(commission.commissionAmount)}</p><p className="text-xs text-slate-500">{new Date(commission.createdAt).toLocaleDateString()}</p></div></article>)}{!report.commissions.items.length && <p className="py-4 text-sm text-slate-500">No matching commissions.</p>}</div>
        {report.commissions.total > report.commissions.pageSize && <div className="mt-4 flex justify-between"><button disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))} className="ui-button ui-button-secondary">Previous</button><span className="self-center text-sm text-slate-500">Page {page}</span><button disabled={!report.commissions.hasMore} onClick={() => setPage((value) => value + 1)} className="ui-button ui-button-secondary">Next</button></div>}
      </div>
    </section>}
  </main>;
}
