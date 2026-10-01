'use client';

import { useEffect } from "react";

export default function FundraisingAdminError({ error, reset }) {
  useEffect(() => { console.error("Fundraising admin page failed", error.digest || "unknown"); }, [error]);
  return <section className="mx-auto max-w-2xl py-12" role="alert">
    <h2 className="text-xl font-bold">Fundraising administration could not load</h2>
    <p className="mt-2 text-sm text-slate-600">Try again. If the issue persists, contact a system administrator.</p>
    <button type="button" onClick={reset} className="mt-4 min-h-10 rounded bg-slate-900 px-4 text-sm font-semibold text-white">Try again</button>
  </section>;
}