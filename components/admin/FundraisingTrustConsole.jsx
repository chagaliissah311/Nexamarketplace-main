'use client';
import { useEffect, useState } from "react";
export default function FundraisingTrustConsole() {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function load() {
    const response = await fetch("/api/admin/fundraising/reports", { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    setRows(data.campaigns);
  }
  useEffect(() => { load().catch((e) => setError(e.message)); }, []);
  async function act(event, campaign, report) {
    event.preventDefault(); setBusy(true); setError("");
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const response = await fetch(report ? "/api/admin/fundraising/reports" : "/api/admin/fundraising/campaign-status", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(report ? { reportId: report.id, status: fields.status, note: fields.note } : { slug: campaign.slug, status: fields.status, reason: fields.note }),
      });
      const data = await response.json(); if (!response.ok) throw new Error(data.error);
      await load();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  return <section className="space-y-4"><h2 className="text-xl font-bold">Risk and reports</h2><p className="text-sm text-slate-600">Signals require human review. A high score does not prove fraud.</p>{error && <p role="alert" className="text-rose-800">{error}</p>}{!rows && !error && <p role="status">Loading risk queue…</p>}{rows?.length === 0 && <p>No campaigns flagged.</p>}{rows?.map((campaign) => <article key={campaign.id} className="rounded-xl border bg-white p-5"><h3 className="font-bold">{campaign.title} · {campaign.status}</h3><p className="mt-2 font-semibold">Risk: {campaign.risk.score}/100</p><ul className="list-inside list-disc text-sm">{campaign.risk.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>{campaign.risk.duplicateIds.length > 0 && <p className="mt-2 break-all text-xs">Matching campaign IDs: {campaign.risk.duplicateIds.join(", ")}</p>}{["active", "paused"].includes(campaign.status) && <form onSubmit={(e) => act(e, campaign)} className="mt-3 flex flex-wrap gap-2"><label>Action<select name="status" className="ml-2 rounded border p-2"><option value={campaign.status === "active" ? "paused" : "active"}>{campaign.status === "active" ? "Pause" : "Resume"}</option><option value="cancelled">Cancel campaign</option></select></label><input aria-label="Reason for campaign action" name="note" required minLength={10} maxLength={1000} placeholder="Reason" className="rounded border p-2" /><button disabled={busy} className="rounded bg-slate-900 px-3 py-2 text-white disabled:opacity-50">Apply</button></form>}{campaign.reports.map((report) => <form key={report.id} onSubmit={(e) => act(e, campaign, report)} className="mt-4 space-y-2 border-t pt-3"><p>{report.reason}: {report.details}</p><label>Report decision<select name="status" className="ml-2 rounded border p-2"><option value="reviewing">Investigating</option><option value="actioned">Action taken</option><option value="dismissed">Dismiss</option></select></label><label className="block">Review note<input name="note" required minLength={10} maxLength={1000} className="ml-2 rounded border p-2" /></label><button disabled={busy} className="rounded border px-3 py-2 disabled:opacity-50">Save report decision</button></form>)}</article>)}</section>;
}
