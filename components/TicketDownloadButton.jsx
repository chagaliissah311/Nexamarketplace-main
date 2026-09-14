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
      // Bounded polling: stop after about a minute instead of polling indefinitely.
      for (let attempt = 0; attempt < 6; attempt += 1) {
        const response = await fetch(`/api/tickets/${encodeURIComponent(ticketCode)}?format=pdf`, {
          headers: { Accept: "application/json" }, cache: "no-store", signal: controller.signal,
        });
        const payload = await response.json();
        if (response.status === 202) {
          setMessage("Your ticket is being prepared. Please wait...");
          if (attempt === 5) break;
          await new Promise((resolve, reject) => {
            const abort = () => { clearTimeout(timer); reject(new DOMException("Aborted", "AbortError")); };
            const timer = setTimeout(() => { controller.signal.removeEventListener("abort", abort); resolve(); }, 10000);
            controller.signal.addEventListener("abort", abort, { once: true });
          });
          continue;
        }
        if (!response.ok || !payload.url) throw new Error(payload.error || "Unable to download ticket. Please try again.");
        window.location.assign(payload.url);
        setMessage("");
        return;
      }
      setMessage("Your ticket is still being prepared. Please try again shortly.");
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
