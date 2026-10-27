"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Download, RefreshCw } from "lucide-react";

function money(value) {
  return `KES ${Number(value || 0).toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default function AdminAmbassadorsPage() {
  const [view, setView] = useState("applications");
  const [applications, setApplications] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [accountPagination, setAccountPagination] = useState(null);
  const [applicationPagination, setApplicationPagination] = useState(null);
  const [report, setReport] = useState(null);
  const [status, setStatus] = useState("");
  const [accountStatus, setAccountStatus] = useState("");
  const [eventId, setEventId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [rates, setRates] = useState({});
  const [references, setReferences] = useState({});
  const [page, setPage] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async (pageValue = page) => {
    setIsLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ view, page: String(pageValue) });
      if (status) params.set("status", status);
      if (accountStatus) params.set("accountStatus", accountStatus);
      if (eventId) params.set("eventId", eventId);
      if (startDate) params.set("startDate", startDate);
      if (endDate) params.set("endDate", endDate);
      const response = await fetch(`/api/admin/ambassadors?${params}`, { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Unable to load ambassador management.");
      if (view === "applications") {
        setApplications(payload.applications?.items || []);
        setApplicationPagination(payload.applications || null);
      } else if (view === "accounts") {
        setAccounts(payload.accounts?.items || []);
        setAccountPagination(payload.accounts || null);
      } else setReport(payload.report);
    } catch (loadError) {
      setError(loadError.message || "Unable to load ambassador management.");
    } finally {
      setIsLoading(false);
    }
  }, [view, page, status, accountStatus, eventId, startDate, endDate]);

  useEffect(() => { load(); }, [load]);

  async function manageAmbassador(ambassador, nextStatus) {
    const rate = Number(rates[ambassador.id] ?? ambassador.commissionRate);
    if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
      setError("Commission rate must be from 0 to 100 percent.");
      return;
    }
    const response = await fetch("/api/admin/ambassadors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "ambassador-status", ambassadorId: ambassador.id, status: nextStatus, commissionRate: rate }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      setError(payload.error || "Unable to update the ambassador.");
      return;
    }
    setNotice(nextStatus === "ACTIVE"
      ? "Ambassador account approved. Requested event links still need approval from each event organizer."
      : `Ambassador account ${nextStatus.toLowerCase()}.`);
    await load();
  }

  async function markPaid(commission) {
    const paidReference = String(references[commission.id] || "").trim();
    if (!paidReference) {
      setError("Enter the M-Pesa payout reference before marking this commission paid.");
      return;
    }
    const response = await fetch("/api/admin/ambassadors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "payout", commissionId: commission.id, paidReference }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      setError(payload.error || "Unable to record the payout.");
      return;
    }
    setNotice("Payout recorded and audited.");
    await load();
  }

  const exportUrl = `/api/admin/ambassadors?${new URLSearchParams({
    view: "ledger",
    format: "csv",
    ...(status ? { status } : {}),
    ...(eventId ? { eventId } : {}),
    ...(startDate ? { startDate } : {}),
    ...(endDate ? { endDate } : {}),
  })}`;

  return <main className="mx-auto max-w-7xl px-4 py-10 text-slate-700">
    <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-600">Administration</p><h1 className="mt-2 text-3xl font-bold text-slate-900">Brand ambassadors</h1><p className="mt-2 text-sm text-slate-500">Review applications, inspect the commission ledger, and record manual payouts.</p></div><Link href="/admin" className="ui-button ui-button-secondary">Admin home</Link></div>
    {error && <p role="alert" className="mt-5 rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
    {notice && <p role="status" className="mt-5 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
    <nav className="mt-6 flex flex-wrap gap-2"><button onClick={() => { setPage(1); setView("applications"); }} className={`ui-button ${view === "applications" ? "ui-button-primary" : "ui-button-secondary"}`}>Applications</button><button onClick={() => { setPage(1); setView("accounts"); }} className={`ui-button ${view === "accounts" ? "ui-button-primary" : "ui-button-secondary"}`}>Accounts</button><button onClick={() => { setPage(1); setView("ledger"); }} className={`ui-button ${view === "ledger" ? "ui-button-primary" : "ui-button-secondary"}`}>Commission ledger</button></nav>
    {view === "accounts" && <section className="mt-5 flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4"><label className="ui-label">Account status<select className="ui-input mt-1" value={accountStatus} onChange={(input) => { setPage(1); setAccountStatus(input.target.value); }}><option value="">Active and suspended</option><option value="ACTIVE">Active</option><option value="SUSPENDED">Suspended</option></select></label><button onClick={() => load()} className="ui-button ui-button-secondary"><RefreshCw className="h-4 w-4" />Refresh</button></section>}
    {view === "ledger" && <section className="mt-5 flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4">
      <label className="ui-label">Event ID<input className="ui-input mt-1" value={eventId} onChange={(input) => { setPage(1); setEventId(input.target.value.trim()); }} placeholder="Optional event ID" /></label>
      <label className="ui-label">Status<select className="ui-input mt-1" value={status} onChange={(input) => { setPage(1); setStatus(input.target.value); }}><option value="">All</option>{["PENDING", "APPROVED", "PAID", "REVERSED"].map((value) => <option key={value}>{value}</option>)}</select></label>
      <label className="ui-label">From<input type="date" className="ui-input mt-1" value={startDate} onChange={(input) => { setPage(1); setStartDate(input.target.value); }} /></label>
      <label className="ui-label">To (exclusive)<input type="date" className="ui-input mt-1" value={endDate} onChange={(input) => { setPage(1); setEndDate(input.target.value); }} /></label>
      <a href={exportUrl} className="ui-button ui-button-secondary"><Download className="h-4 w-4" />Export CSV</a>
      <button onClick={() => load()} className="ui-button ui-button-secondary"><RefreshCw className="h-4 w-4" />Refresh</button>
    </section>}
    {isLoading && <p className="mt-5 text-sm text-slate-500">Loading…</p>}
    {view === "applications" && <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5"><h2 className="text-lg font-bold text-slate-900">Pending ambassador applications ({applicationPagination?.total || 0})</h2><p className="mt-1 text-sm text-slate-500">Approving an application activates the account. Event organizers separately approve requested event links.</p><div className="mt-4 space-y-3">{applications.map((ambassador) => <article key={ambassador.id} className="rounded-xl border border-slate-200 p-4"><div className="flex flex-wrap items-start justify-between gap-4"><div><h3 className="font-semibold text-slate-900">{ambassador.displayName}</h3><p className="mt-1 text-sm text-slate-500">Referral code {ambassador.referralCode} · applied {new Date(ambassador.createdAt).toLocaleDateString()}</p><p className="mt-2 text-sm text-slate-600">Requested events: {ambassador.eventAssignments.length ? ambassador.eventAssignments.map((assignment) => `${assignment.event.title} (${assignment.status})`).join(", ") : "None"}</p></div><div className="flex items-end gap-2"><label className="ui-label">Default rate (%)<input type="number" min="0" max="100" step="0.01" className="ui-input mt-1 w-32" value={rates[ambassador.id] ?? ambassador.commissionRate} onChange={(input) => setRates((current) => ({ ...current, [ambassador.id]: input.target.value }))} /></label><button onClick={() => manageAmbassador(ambassador, "ACTIVE")} className="ui-button ui-button-primary">Approve account</button></div></div></article>)}{!applications.length && <p className="py-6 text-sm text-slate-500">No pending applications.</p>}{applicationPagination?.total > applicationPagination?.pageSize && <div className="flex justify-between"><button disabled={page <= 1} onClick={() => { const next = page - 1; setPage(next); load(next); }} className="ui-button ui-button-secondary">Previous</button><span className="self-center text-sm text-slate-500">Page {page}</span><button disabled={!applicationPagination.hasMore} onClick={() => { const next = page + 1; setPage(next); load(next); }} className="ui-button ui-button-secondary">Next</button></div>}</div></section>}
    {view === "accounts" && <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5"><h2 className="text-lg font-bold text-slate-900">Ambassador accounts ({accountPagination?.total || 0})</h2><div className="mt-4 space-y-3">{accounts.map((ambassador) => <article key={ambassador.id} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 p-4"><div><h3 className="font-semibold text-slate-900">{ambassador.displayName}</h3><p className="mt-1 text-sm text-slate-500">{ambassador.referralCode} · {ambassador.status} · {ambassador.eventAssignments.length} event assignments</p></div><div className="flex items-end gap-2"><label className="ui-label">Default rate (%)<input type="number" min="0" max="100" step="0.01" className="ui-input mt-1 w-32" value={rates[ambassador.id] ?? ambassador.commissionRate} onChange={(input) => setRates((current) => ({ ...current, [ambassador.id]: input.target.value }))} /></label><button onClick={() => manageAmbassador(ambassador, ambassador.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE")} className={`ui-button ${ambassador.status === "ACTIVE" ? "ui-button-danger" : "ui-button-primary"}`}>{ambassador.status === "ACTIVE" ? "Suspend" : "Reactivate"}</button></div></article>)}{!accounts.length && <p className="py-6 text-sm text-slate-500">No ambassador accounts found.</p>}{accountPagination?.total > accountPagination?.pageSize && <div className="flex justify-between"><button disabled={page <= 1} onClick={() => { const next = page - 1; setPage(next); load(next); }} className="ui-button ui-button-secondary">Previous</button><span className="self-center text-sm text-slate-500">Page {page}</span><button disabled={!accountPagination.hasMore} onClick={() => { const next = page + 1; setPage(next); load(next); }} className="ui-button ui-button-secondary">Next</button></div>}</div></section>}
    {view === "ledger" && report && <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-bold text-slate-900">Commission records ({report.total})</h2><p className="text-xs text-slate-500">CSV exports are capped at 5,000 rows per request.</p></div><div className="mt-4 overflow-x-auto"><table className="w-full min-w-[900px] text-left text-sm"><thead className="border-b text-xs uppercase tracking-wider text-slate-500"><tr><th className="py-3">Ambassador</th><th>Referral</th><th>Event</th><th>Tickets</th><th>Commission</th><th>Status</th><th>Paid reference</th><th></th></tr></thead><tbody>{report.items.map((commission) => <tr key={commission.id} className="border-b border-slate-100"><td className="py-3 font-semibold text-slate-900">{commission.ambassador}</td><td>{commission.referralCode}</td><td>{commission.event}</td><td>{commission.ticketCount}</td><td>{money(commission.amount)}</td><td>{commission.status}</td><td>{commission.paidReference || "—"}</td><td>{commission.status === "APPROVED" && <div className="flex items-center gap-2"><input aria-label="M-Pesa payout reference" className="ui-input w-36" maxLength="100" placeholder="M-Pesa ref" value={references[commission.id] || ""} onChange={(input) => setReferences((current) => ({ ...current, [commission.id]: input.target.value }))} /><button onClick={() => markPaid(commission)} className="ui-button ui-button-primary">Mark paid</button></div>}</td></tr>)}{!report.items.length && <tr><td colSpan="8" className="py-6 text-center text-slate-500">No commissions match these filters.</td></tr>}</tbody></table></div>{report.total > report.pageSize && <div className="mt-4 flex justify-between"><button disabled={page <= 1} onClick={() => { const next = page - 1; setPage(next); load(next); }} className="ui-button ui-button-secondary">Previous</button><span className="self-center text-sm text-slate-500">Page {page}</span><button disabled={!report.hasMore} onClick={() => { const next = page + 1; setPage(next); load(next); }} className="ui-button ui-button-secondary">Next</button></div>}</section>}
  </main>;
}
