'use client';

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, ExternalLink, LoaderCircle, RotateCcw, X } from "lucide-react";
import FundraisingTrustConsole from "./FundraisingTrustConsole";

export default function FundraisingModerationConsole() {
  const [campaigns, setCampaigns] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [notes, setNotes] = useState({});
  const [error, setError] = useState("");

  async function loadQueue() {
    setError("");
    try {
      const response = await fetch("/api/admin/fundraising/campaigns", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to load moderation queue");
      setCampaigns(result.campaigns || []);
    } catch (caughtError) {
      setError(caughtError.message);
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => { loadQueue(); }, []);

  async function decide(campaignId, decision) {
    setBusyId(campaignId);
    setError("");
    try {
      const response = await fetch("/api/admin/fundraising/campaigns", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ campaignId, decision, note: notes[campaignId] || "" }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Campaign decision failed");
      setCampaigns((current) => current.filter((campaign) => campaign.id !== campaignId));
    } catch (caughtError) {
      setError(caughtError.message);
    } finally {
      setBusyId(null);
    }
  }

  if (isLoading) return <div className="h-64 animate-pulse rounded-2xl bg-slate-100" />;
  return (
    <div className="space-y-5">
      <FundraisingTrustConsole />
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-200 pb-5"><div><p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-800">Fundraising</p><h1 className="mt-1 text-2xl font-bold">Campaign moderation</h1></div><Link href="/admin/fundraising/kyc" className="text-sm font-semibold text-emerald-800 hover:underline">Creator KYC queue</Link></div>
      {error ? <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{error}</p> : null}
      {campaigns.length ? campaigns.map((campaign) => (
        <article key={campaign.id} className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2"><span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900">Pending review</span><span className="text-xs text-slate-500">{new Date(campaign.createdAt).toLocaleDateString("en-KE", { dateStyle: "medium" })}</span></div>
              <h2 className="mt-3 text-lg font-bold text-slate-900">{campaign.title}</h2>
              <p className="mt-1 text-sm text-slate-600">Creator: {campaign.owner.name} · {campaign.owner.email}</p>
              <p className="mt-3 text-sm leading-6 text-slate-700">{campaign.summary}</p>
              <p className="mt-3 whitespace-pre-line text-sm leading-6 text-slate-600">{campaign.story}</p>
              <Link href={`/fundraising/${campaign.slug}`} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-800 hover:underline">Open campaign preview <ExternalLink size={14} /></Link>
            </div>
          </div>
          <label className="mt-5 block text-xs font-semibold text-slate-700" htmlFor={`moderation-note-${campaign.id}`}>Decision note</label>
          <textarea id={`moderation-note-${campaign.id}`} rows={2} maxLength={1000} value={notes[campaign.id] || ""} onChange={(event) => setNotes((current) => ({ ...current, [campaign.id]: event.target.value }))} placeholder="Required when rejecting or requesting changes" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100" />
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" disabled={busyId === campaign.id} onClick={() => decide(campaign.id, "approve")} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-emerald-800 px-4 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-50">{busyId === campaign.id ? <LoaderCircle className="animate-spin" size={15} /> : <Check size={15} />}Approve</button>
            <button type="button" disabled={busyId === campaign.id} onClick={() => decide(campaign.id, "request_changes")} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-amber-300 px-4 text-sm font-semibold text-amber-900 hover:bg-amber-50 disabled:opacity-50"><RotateCcw size={15} />Request changes</button>
            <button type="button" disabled={busyId === campaign.id} onClick={() => decide(campaign.id, "reject")} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-rose-200 px-4 text-sm font-semibold text-rose-800 hover:bg-rose-50 disabled:opacity-50"><X size={15} />Reject</button>
          </div>
        </article>
      )) : <div className="border-y border-slate-200 py-12 text-center"><p className="font-semibold text-slate-900">No campaigns are waiting for review</p><p className="mt-1 text-sm text-slate-500">New submissions will appear here.</p></div>}
    </div>
  );
}
