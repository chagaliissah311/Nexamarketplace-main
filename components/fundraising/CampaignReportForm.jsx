'use client';
import { useState } from "react";
export default function CampaignReportForm({ slug }) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault(); setBusy(true); setMessage("");
    const form = event.currentTarget;
    const fields = new FormData(form);
    try {
      const response = await fetch(`/api/fundraising/campaigns/${encodeURIComponent(slug)}/reports`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.fromEntries(fields)) });
      const data = await response.json();
      if (!response.ok) throw new Error(response.status === 401 ? "Please sign in to report this campaign." : data.error);
      setMessage("Your report has been sent for review."); form.reset();
    } catch (error) { setMessage(error.message || "Unable to send report."); } finally { setBusy(false); }
  }
  return <details className="rounded-xl border border-slate-200 bg-white p-5"><summary className="cursor-pointer font-semibold">Report this campaign</summary><form onSubmit={submit} className="mt-4 space-y-3"><label className="block">Reason<select name="reason" className="mt-1 block w-full rounded border p-2"><option value="suspected_fraud">Suspected fraud</option><option value="duplicate">Duplicate campaign</option><option value="misleading">Misleading information</option><option value="other">Other concern</option></select></label><label className="block">Details<textarea name="details" required minLength={10} maxLength={2000} className="mt-1 block w-full rounded border p-2" /></label><button disabled={busy} className="rounded bg-slate-900 px-4 py-2 text-white disabled:opacity-50">{busy ? "Sending…" : "Send report"}</button><p role="status">{message}</p></form></details>;
}
