'use client';

import { useState } from "react";
import { Download } from "lucide-react";

const reports = [
  ["donations", "Donation ledger"],
  ["payouts", "Payout ledger"],
  ["campaigns", "Campaign summaries"],
];

export default function FundraisingExportsConsole() {
  const [type, setType] = useState("donations");
  return <section className="max-w-3xl space-y-5">
    <header className="border-b border-slate-200 pb-4">
      <p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-800">Finance operations</p>
      <h2 className="mt-1 text-2xl font-bold">Fundraising reports</h2>
    </header>
    <label className="block max-w-md text-sm font-semibold">Report
      <select value={type} onChange={(event) => setType(event.target.value)} className="mt-1 min-h-11 w-full rounded border border-slate-300 bg-white px-3">
        {reports.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
    </label>
    <div className="flex flex-wrap gap-3">
      {[ ["csv", "Download CSV"], ["pdf", "Download PDF"] ].map(([format, label]) => <a key={format} href={`/api/admin/fundraising/exports?type=${type}&format=${format}`} className="inline-flex min-h-11 items-center gap-2 rounded bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-700"><Download size={16} aria-hidden="true" />{label}</a>)}
    </div>
    <p className="text-sm text-slate-600">Exports include at most the latest 5,000 records. Donor email addresses and payment phone numbers are excluded.</p>
  </section>;
}