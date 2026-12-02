"use client";

import { useState } from "react";
import { DownloadIcon } from "lucide-react";

export default function TicketSheetDownloadButton({ eventId, tierId, eventTitle, tierName }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function download() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const params = new URLSearchParams({ eventId, tierId });
      const response = await fetch(`/api/tickets/download?${params}`, { cache: "no-store" });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload.error || "Unable to prepare this ticket PDF.");
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${eventTitle}-${tierName}.pdf`.replace(/[^a-z0-9._-]+/gi, "-");
      link.click();
      URL.revokeObjectURL(url);
    } catch (downloadError) {
      setError(downloadError.message || "Unable to prepare this ticket PDF.");
    } finally { setBusy(false); }
  }
  return <span className="inline-flex flex-col items-start">
    <button type="button" disabled={busy} onClick={download} className="inline-flex items-center gap-1 text-sm font-medium text-violet-700 disabled:opacity-60">
      <DownloadIcon size={14} />{busy ? "Preparing PDF…" : `Download ${tierName} tickets`}
    </button>
    {error && <span role="status" className="mt-1 text-xs text-rose-700">{error}</span>}
  </span>;
}
