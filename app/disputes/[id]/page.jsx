"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";

export default function DisputeEvidencePage({ params }) {
  const { id } = use(params);
  const [data, setData] = useState({ evidence: [], timeline: [] });
  const [form, setForm] = useState({ kind: "NOTE", note: "", url: "" });
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const response = await fetch(`/api/disputes/${id}/evidence`, { cache: "no-store" });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) return toast.error(body.error || "Unable to load case");
    setData(body);
  }, [id]);
  useEffect(() => { load(); }, [load]);

  async function submit(event) {
    event.preventDefault(); setBusy(true);
    const response = await fetch(`/api/disputes/${id}/evidence`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
    const body = await response.json().catch(() => ({})); setBusy(false);
    if (!response.ok) return toast.error(body.error || "Unable to add evidence");
    setForm({ kind: "NOTE", note: "", url: "" }); toast.success("Evidence added"); load();
  }

  return <main className="mx-auto max-w-5xl px-4 py-10">
    <Link href="/disputes" className="text-sm font-medium text-indigo-600">← Back to disputes</Link>
    <h1 className="mt-4 text-3xl font-bold">Case evidence and timeline</h1>
    <p className="mt-1 text-sm text-slate-500">Case #{id.slice(-10).toUpperCase()}</p>
    <div className="mt-8 grid gap-6 lg:grid-cols-2">
      <section className="rounded-2xl border bg-white p-5"><h2 className="font-semibold">Submit evidence</h2><form onSubmit={submit} className="mt-4 space-y-3"><select value={form.kind} onChange={(e) => setForm({...form, kind: e.target.value})} className="w-full rounded-lg border px-3 py-2"><option>NOTE</option><option>IMAGE</option><option>DOCUMENT</option><option>DELIVERY_PROOF</option><option>PAYMENT_PROOF</option></select><textarea value={form.note} onChange={(e) => setForm({...form, note: e.target.value})} className="min-h-28 w-full rounded-lg border px-3 py-2" placeholder="Explain what this evidence proves"/><input type="url" value={form.url} onChange={(e) => setForm({...form, url: e.target.value})} className="w-full rounded-lg border px-3 py-2" placeholder="HTTPS evidence link (optional)"/><button disabled={busy} className="w-full rounded-lg bg-slate-900 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Submitting…" : "Add evidence"}</button></form></section>
      <section className="rounded-2xl border bg-white p-5"><h2 className="font-semibold">Evidence</h2><div className="mt-4 space-y-3">{data.evidence.length === 0 ? <p className="text-sm text-slate-500">No evidence submitted.</p> : data.evidence.map((item) => <article key={item.id} className="rounded-xl bg-slate-50 p-3"><p className="text-xs font-bold text-indigo-600">{item.kind}</p>{item.note && <p className="mt-1 text-sm">{item.note}</p>}{item.url && <a href={item.url} target="_blank" rel="noreferrer" className="mt-2 block text-sm text-indigo-600 underline">Open attachment</a>}<time className="mt-2 block text-xs text-slate-400">{new Date(item.createdAt).toLocaleString()}</time></article>)}</div></section>
    </div>
    <section className="mt-6 rounded-2xl border bg-white p-5"><h2 className="font-semibold">Case timeline</h2><ol className="mt-4 space-y-3">{data.timeline.map((item) => <li key={item.id} className="border-l-2 border-indigo-200 pl-4"><p className="text-sm font-medium">{item.action.replaceAll("_", " ")}</p><p className="text-xs text-slate-500">{item.fromStatus && `${item.fromStatus} → `}{item.toStatus || ""} · {new Date(item.createdAt).toLocaleString()}</p>{item.note && <p className="mt-1 text-sm text-slate-600">{item.note}</p>}</li>)}</ol></section>
  </main>;
}
