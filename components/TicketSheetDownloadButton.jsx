"use client";

import { useRef, useState } from "react";
import { DownloadIcon } from "lucide-react";

export default function TicketSheetDownloadButton({ eventId, tierId, eventTitle, tierName }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [quantity, setQuantity] = useState(10);
  const requestId = useRef(null);
  const requestStorageKey = `nexa-ticket-batch:${eventId}:${tierId}`;
  async function download() {
    if (busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      requestId.current ||= localStorage.getItem(requestStorageKey) || crypto.randomUUID();
      localStorage.setItem(requestStorageKey, requestId.current);
      const response = await fetch("/api/organizer/physical-tickets/batches", { method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ eventId, tierId, quantity: Number(quantity), requestId: requestId.current }) });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        if (response.status !== 503) { requestId.current = null; localStorage.removeItem(requestStorageKey); }
        throw new Error(payload.error || "Unable to prepare this ticket PDF.");
      }
      if (response.headers.get("content-type")?.includes("application/json")) {
        const payload = await response.json();
        requestId.current = null;
        localStorage.removeItem(requestStorageKey);
        const warnings = Array.isArray(payload.warnings) ? ` ${payload.warnings.join(" ")}` : "";
        setMessage(`Pay-first batch ${payload.batchNumber} created with ${payload.quantity} tickets.${warnings}`);
        return;
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${eventTitle}-${tierName}.pdf`.replace(/[^a-z0-9._-]+/gi, "-");
      link.click();
      URL.revokeObjectURL(url);
      requestId.current = null;
      localStorage.removeItem(requestStorageKey);
    } catch (downloadError) {
      setError(downloadError.message || "Unable to prepare this ticket PDF.");
    } finally { setBusy(false); }
  }
  return <span className="inline-flex flex-col items-start gap-1">
    <label className="text-xs font-medium text-slate-600">Quantity
      <input aria-label={`${tierName} ticket quantity`} type="number" min="1" max="2000" step="1" value={quantity} onChange={(event) => setQuantity(event.target.value)} className="ui-input ml-2 w-24 px-2 py-1" />
    </label>
    <button type="button" disabled={busy || !Number.isInteger(Number(quantity)) || Number(quantity) < 1 || Number(quantity) > 2000} onClick={download} className="inline-flex items-center gap-1 text-sm font-medium text-violet-700 disabled:opacity-60">
      <DownloadIcon size={14} />{busy ? "Preparing PDF…" : `Generate ${tierName} tickets`}
    </button>
    {error && <span role="status" className="mt-1 text-xs text-rose-700">{error}</span>}
    {message && <span role="status" className="mt-1 text-xs text-emerald-700">{message}</span>}
  </span>;
}
