"use client";

import { useRef, useState } from "react";
import { DownloadIcon } from "lucide-react";
import { validatePhysicalTicketQrBaseUrl } from "@/lib/physicalTicketPdf";

const qrBaseUrl = (() => {
  try { return validatePhysicalTicketQrBaseUrl(process.env.NEXT_PUBLIC_BASE_URL); }
  catch { return process.env.NEXT_PUBLIC_BASE_URL?.trim() || ""; }
})();

export default function TicketSheetDownloadButton({ eventId, tierId, eventTitle, tierName }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [progress, setProgress] = useState(null);
  const [quantity, setQuantity] = useState(10);
  const requestId = useRef(null);
  const requestStorageKey = `nexa-ticket-batch:${eventId}:${tierId}`;
  async function download() {
    if (busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      validatePhysicalTicketQrBaseUrl(process.env.NEXT_PUBLIC_BASE_URL);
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
        const codesResponse = await fetch(
          `/api/organizer/physical-tickets/batches/${encodeURIComponent(payload.batchId)}/codes`,
          { cache: "no-store" },
        );
        const codesPayload = await codesResponse.json().catch(() => ({}));
        if (!codesResponse.ok) throw new Error(codesPayload.error || "Saved ticket codes could not be loaded.");
        if (codesPayload.tickets.length === 0) throw new Error("No saved ticket codes are available.");

        const {
          splitPhysicalTicketPdfChunks,
          buildPayFirstTicketPdf,
          payFirstPdfFilename,
        } = await import("@/lib/physicalTicketPdf");
        validatePhysicalTicketQrBaseUrl(codesPayload.siteUrl);
        const chunks = splitPhysicalTicketPdfChunks(codesPayload.tickets);
        for (let partIndex = 0; partIndex < chunks.length; partIndex += 1) {
          const partNumber = chunks.length > 1 ? partIndex + 1 : null;
          setProgress({ part: partIndex + 1, parts: chunks.length, generated: 0, total: chunks[partIndex].length });
          const bytes = await buildPayFirstTicketPdf({
            tickets: chunks[partIndex],
            event: codesPayload.event,
            tierName: codesPayload.tier.name,
            tierPriceKes: codesPayload.tierPriceKes,
            siteUrl: codesPayload.siteUrl,
            onProgress: (generated, total) => setProgress({ part: partIndex + 1, parts: chunks.length, generated, total }),
          });
          const blob = new Blob([bytes], { type: "application/pdf" });
          const url = URL.createObjectURL(blob);
          const link = document.createElement("a");
          link.href = url;
          link.download = payFirstPdfFilename(codesPayload.tier.name, codesPayload.batchNumber, partNumber);
          document.body.appendChild(link);
          link.click();
          link.remove();
          URL.revokeObjectURL(url);
        }
        setProgress(null);
        setMessage(`Pay-first batch ${payload.batchNumber} PDF${chunks.length > 1 ? " parts" : ""} created with ${payload.quantity} tickets.${warnings}`);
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
    <span className="text-xs text-slate-600">QR base URL: <span className="font-mono">{qrBaseUrl || "(empty)"}</span></span>
    <label className="text-xs font-medium text-slate-600">Quantity
      <input aria-label={`${tierName} ticket quantity`} type="number" min="1" max="2000" step="1" value={quantity} onChange={(event) => setQuantity(event.target.value)} className="ui-input ml-2 w-24 px-2 py-1" />
    </label>
    <button type="button" disabled={busy || !Number.isInteger(Number(quantity)) || Number(quantity) < 1 || Number(quantity) > 2000} onClick={download} className="inline-flex items-center gap-1 text-sm font-medium text-violet-700 disabled:opacity-60">
      <DownloadIcon size={14} />{busy ? "Preparing PDF…" : `Generate ${tierName} tickets`}
    </button>
    {error && <span role="status" className="mt-1 text-xs text-rose-700">{error}</span>}
    {message && <span role="status" className="mt-1 text-xs text-emerald-700">{message}</span>}
    {progress && <span role="progressbar" aria-label="Ticket PDF generation progress" aria-valuemin={1} aria-valuemax={progress.total} aria-valuenow={progress.generated} className="mt-1 text-xs text-slate-600">
      PDF part {progress.part}/{progress.parts}: {progress.generated}/{progress.total} tickets
    </span>}
  </span>;
}
