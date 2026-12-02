"use client";

import { useEffect, useRef, useState } from "react";
import { DownloadIcon } from "lucide-react";

export default function TicketDownloadButton({ ticketCode }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const active = useRef(null);
  useEffect(() => () => active.current?.abort(), []);

  async function download() {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setMessage("");
    try {
      {
        const response = await fetch(`/api/tickets/${encodeURIComponent(ticketCode)}?format=pdf`, {
          cache: "no-store", signal: controller.signal,
        });
        if (!response.ok) {
          const payload = await response.json().catch(() => ({}));
          throw new Error(payload.error || "Unable to download ticket. Please try again.");
        }
        const blob = await response.blob();
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `${ticketCode}.pdf`;
        link.click();
        URL.revokeObjectURL(url);
        setMessage("");
        return;
      }
    } catch (error) {
      if (error.name !== "AbortError") setMessage(error.message || "Unable to download ticket. Please try again.");
    } finally {
      active.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return <span>
    <button type="button" onClick={download} disabled={busy} className="inline-flex items-center gap-1 text-sm font-medium text-violet-700 disabled:opacity-60">
      <DownloadIcon size={14} /> {busy ? "Preparing ticket..." : "Ticket PDF"}
    </button>
    {message && <span role="status" className="block mt-1 text-xs text-slate-600">{message}</span>}
  </span>;
}
