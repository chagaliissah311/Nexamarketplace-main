'use client';

import Link from "next/link";
import { useEffect } from "react";

export default function FundraisingError({ error, reset }) {
  useEffect(() => { console.error("Fundraising page failed", error.digest || "unknown"); }, [error]);
  return <main className="mx-auto max-w-2xl px-4 py-16 text-center" role="alert">
    <h1 className="text-2xl font-bold">This fundraising page could not load</h1>
    <p className="mt-2 text-slate-600">Your information is safe. Try loading the page again.</p>
    <div className="mt-6 flex justify-center gap-3"><button type="button" onClick={reset} className="min-h-11 rounded bg-slate-900 px-4 font-semibold text-white">Try again</button><Link href="/fundraising" className="inline-flex min-h-11 items-center rounded border px-4 font-semibold">Back to fundraisers</Link></div>
  </main>;
}