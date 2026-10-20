"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

export default function StayRoomTypeForm({ productId }) {
  const router = useRouter();
  const [form, setForm] = useState({ name: "", quantity: "1", nightlyPrice: "", cleaningFee: "0", minNights: "1" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const response = await fetch(`/api/store/stays/${encodeURIComponent(productId)}/units`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, quantity: Number(form.quantity), minNights: Number(form.minNights) }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not add room type");
      router.push("/store/rentals/stays"); router.refresh();
    } catch (cause) { setError(cause.message); } finally { setBusy(false); }
  }
  const fields = [["Room type name", "name", "text"], ["Room quantity", "quantity", "number"], ["Nightly price (KES)", "nightlyPrice", "number"], ["Cleaning fee (KES)", "cleaningFee", "number"], ["Minimum nights", "minNights", "number"]];
  return <main className="mx-auto max-w-2xl px-4 py-8"><Link href="/store/rentals/stays" className="text-sm text-slate-500 underline">Back to stays</Link><h1 className="mt-4 text-2xl font-black">Add hotel room type</h1><p className="mt-1 text-sm text-slate-500">Room count and pricing are validated and stored on the server.</p><form onSubmit={submit} className="mt-5 space-y-4 rounded-2xl border bg-white p-5">{fields.map(([label, key, type]) => <label key={key} className="block text-sm font-semibold">{label}<input required value={form[key]} onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.value }))} type={type} min={key === "nightlyPrice" ? "0.01" : key === "name" ? undefined : "0"} step={key.includes("Price") || key === "cleaningFee" ? "0.01" : undefined} className="mt-1 min-h-11 w-full rounded-xl border px-3 text-sm font-normal" /></label>)}{error && <p role="alert" className="text-sm text-rose-700">{error}</p>}<button disabled={busy} className="min-h-11 w-full rounded-xl bg-slate-900 px-4 font-bold text-white">{busy ? "Saving…" : "Add room type"}</button></form></main>;
}
