'use client';
import { useState } from "react";
import { useRouter } from "next/navigation";
export default function TrustActionForm({ endpoint, method = "POST", values = {}, fields = [], label, onDone }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const router = useRouter();
  async function submit(event) {
    event.preventDefault(); setBusy(true); setMessage("");
    const input = { ...values, ...Object.fromEntries(new FormData(event.currentTarget)) };
    if (Object.hasOwn(input, "requestedAmountKes")) {
      if (!/^\d+$/.test(input.requestedAmountKes)) { setMessage("Enter a whole KES amount."); setBusy(false); return; }
      input.requestedAmountCents = Number(input.requestedAmountKes) * 100;
      delete input.requestedAmountKes;
    }
    try {
      const response = await fetch(endpoint, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to complete request");
      setMessage("Saved.");
      if (onDone) await onDone();
      router.refresh();
    } catch (error) { setMessage(error.message); } finally { setBusy(false); }
  }
  return <form onSubmit={submit} className="mt-3 space-y-3">{fields.map((field) => <label key={field.name} className="block text-sm font-medium">{field.label}<input name={field.name} type={field.type || "text"} required={field.required !== false} minLength={field.minLength} maxLength={field.maxLength || 2000} min={field.type === "number" ? 1 : undefined} step={field.type === "number" ? 1 : undefined} className="mt-1 block w-full rounded-lg border border-slate-300 p-2" /></label>)}<button disabled={busy} className="min-h-10 rounded-lg bg-emerald-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Saving…" : label}</button><p role="status" className="text-sm">{message}</p></form>;
}
