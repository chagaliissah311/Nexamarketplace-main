"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, Download, QrCode, RefreshCw, Users, WifiOff } from "lucide-react";
import jsQR from "jsqr";
import TicketCameraScanner from "@/components/TicketCameraScanner";
import TicketDownloadButton from "@/components/TicketDownloadButton";
import TicketSheetDownloadButton from "@/components/TicketSheetDownloadButton";
import { extractTicketCode } from "@/lib/ticketScan";

export default function OrganizerCheckInPage() {
  const [eventId, setEventId] = useState("");
  const [ticketCode, setTicketCode] = useState("");
  const [data, setData] = useState(null);
  const [message, setMessage] = useState("");
  const [checkInMode, setCheckInMode] = useState("enter");
  const [offlineQueue, setOfflineQueue] = useState([]);
  const [checkInResult, setCheckInResult] = useState(null);
  const [paymentPhone, setPaymentPhone] = useState("");
  const canvasRef = useRef(null);
  const imageInputRef = useRef(null);
  const load = useCallback(async () => {
    if (!eventId) return;
    const response = await fetch(`/api/events/check-in?eventId=${encodeURIComponent(eventId)}`);
    const payload = await response.json();
    if (response.ok) { setData(payload); localStorage.setItem(`nexa-attendees-${eventId}`, JSON.stringify(payload)); }
    else setMessage(payload.error);
  }, [eventId]);
  useEffect(() => { if (eventId) { load(); setOfflineQueue(JSON.parse(localStorage.getItem(`nexa-checkin-queue-${eventId}`) || "[]")); } }, [eventId, load]);
  const storeQueue = (queue) => { setOfflineQueue(queue); localStorage.setItem(`nexa-checkin-queue-${eventId}`, JSON.stringify(queue)); };
  async function checkIn(codeValue = ticketCode, fromQueue = false) {
    setMessage("");
    setCheckInResult(null);
    const code = extractTicketCode(codeValue);
    if (!code) { setMessage("This QR code does not contain a valid ticket code."); return false; }
    if (!eventId) { setMessage("Load the event before validating tickets."); return false; }
    try {
      const response = await fetch("/api/events/check-in", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ticketCode: code, eventId }) });
      const payload = await response.json();
      if (payload.alreadyUsed) {
        setCheckInResult({ status: "ALREADY_USED", ticketCode: code, checkedInAt: payload.checkedInAt });
        setMessage("ALREADY USED");
        return false;
      }
      if (payload.status === "UNPAID") {
        setCheckInResult({ status: "UNPAID", ticketCode: code });
        setMessage("NOT PAID");
        return false;
      }
      if (payload.status === "VOID") {
        setCheckInResult({ status: "VOIDED", ticketCode: code });
        setMessage("VOIDED");
        return false;
      }
      setMessage(response.ok ? `Checked in: ${payload.ticket.ticketCode}` : payload.error || "Unable to check in ticket.");
      if (response.ok) {
        setCheckInResult({ status: "ADMITTED", ticketCode: payload.ticket.ticketCode });
        setTicketCode("");
        if (!fromQueue) await load();
        return true;
      }
      return false;
    } catch {
      if (fromQueue) return false;
      if (!eventId) return setMessage("Load an event before using offline check-in.");
      const queue = [...offlineQueue.filter((item) => item.ticketCode !== code), { ticketCode: code, queuedAt: new Date().toISOString() }];
      storeQueue(queue); setTicketCode(""); setMessage(`${code} queued offline. Entry is pending server validation.`); return false;
    }
  }
  async function sendPaymentPrompt() {
    const code = checkInResult?.ticketCode;
    if (!code || !paymentPhone.trim()) return setMessage("Enter the staff member's M-Pesa phone number.");
    try {
      const response = await fetch("/api/physical-tickets/public/pay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ shortCode: code, phone: paymentPhone }),
      });
      const payload = await response.json();
      setMessage(response.ok ? "Payment prompt sent." : payload.error || "Unable to send payment prompt.");
    } catch {
      setMessage("Unable to send payment prompt.");
    }
  }
  async function syncQueue() { if (!navigator.onLine) return setMessage("Still offline. Connect to sync queued scans."); const remaining = []; let synced = 0; for (const item of offlineQueue) { if (await checkIn(item.ticketCode, true)) synced += 1; else remaining.push(item); } storeQueue(remaining); await load(); setMessage(`${synced} offline scan${synced === 1 ? "" : "s"} validated; ${remaining.length} still pending.`); }
  async function decodeCameraPhoto(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const objectUrl = URL.createObjectURL(file);
      try {
        const { BrowserQRCodeReader } = await import("@zxing/browser");
        const reader = new BrowserQRCodeReader();
        const image = new Image();
        image.src = objectUrl;
        await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = reject; });
        const decoded = await reader.decodeFromImageElement(image);
        if (decoded?.getText()) {
          URL.revokeObjectURL(objectUrl);
          return checkIn(decoded.getText());
        }
      } catch {}
      URL.revokeObjectURL(objectUrl);
      const image = await createImageBitmap(file, { imageOrientation: "from-image" });
      const canvas = canvasRef.current;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      const scale = Math.min(1, 1800 / image.width);
      const width = Math.max(1, Math.round(image.width * scale));
      const height = Math.max(1, Math.round(image.height * scale));
      const regions = [
        [0, 0, width, height],
        [0, 0, Math.round(width * 0.7), Math.round(height * 0.7)],
        [Math.round(width * 0.3), 0, width, Math.round(height * 0.7)],
        [0, Math.round(height * 0.3), Math.round(width * 0.7), height],
        [Math.round(width * 0.3), Math.round(height * 0.3), width, height],
      ];
      for (const [left, top, right, bottom] of regions) {
        const regionWidth = right - left;
        const regionHeight = bottom - top;
        canvas.width = regionWidth;
        canvas.height = regionHeight;
        context.drawImage(image, left / scale, top / scale, regionWidth / scale, regionHeight / scale, 0, 0, regionWidth, regionHeight);
        const result = jsQR(context.getImageData(0, 0, regionWidth, regionHeight).data, regionWidth, regionHeight, { inversionAttempts: "attemptBoth" });
        if (result?.data) {
          image.close();
          return checkIn(result.data);
        }
      }
      image.close();
      setMessage("No QR code found in that photo. Move closer, keep the code bright, and try again.");
    } catch (error) {
      setMessage(`QR photo could not be read: ${error?.message || "try again"}.`);
    }
  }
  function openOffline() { const cached = localStorage.getItem(`nexa-attendees-${eventId}`); if (cached) { setData(JSON.parse(cached)); setMessage("Showing the last offline attendee snapshot."); } }
  return <main className="mx-auto max-w-6xl px-4 py-10 text-slate-700">
    <p className="text-xs font-bold uppercase tracking-widest text-violet-600">Event operations</p><h1 className="mt-2 text-3xl font-bold text-slate-900">Check-in desk</h1><p className="mt-2 text-sm text-slate-500">Enter or scan the ticket number printed on the buyer&apos;s ticket. Staff access is enforced and every ticket can be accepted only once.</p>
    <div className="mt-6 flex flex-wrap gap-3"><input className="ui-input max-w-md" placeholder="Event ID" value={eventId} onChange={(e) => setEventId(e.target.value)} /><button onClick={load} className="ui-button ui-button-secondary"><RefreshCw className="h-4 w-4" />Load</button><button onClick={openOffline} className="ui-button ui-button-secondary">Offline snapshot</button>{eventId && <a className="ui-button ui-button-secondary" href={`/api/events/check-in?eventId=${encodeURIComponent(eventId)}&format=csv`}><Download className="h-4 w-4" />Attendee CSV</a>}{offlineQueue.length > 0 && <button onClick={syncQueue} className="ui-button ui-button-secondary"><WifiOff className="h-4 w-4" />Sync {offlineQueue.length} pending</button>}</div>
    <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5"><h2 className="font-bold text-slate-900"><QrCode className="mr-2 inline h-5 w-5" />Check ticket</h2><div className="mt-4 flex flex-wrap gap-3"><button type="button" onClick={() => setCheckInMode("scan")} className={`ui-button ${checkInMode === "scan" ? "ui-button-primary" : "ui-button-secondary"}`}><Camera className="h-4 w-4" />Scan QR</button><button type="button" onClick={() => setCheckInMode("enter")} className={`ui-button ${checkInMode === "enter" ? "ui-button-primary" : "ui-button-secondary"}`}>Enter ticket code</button></div>{checkInMode === "enter" ? <div className="mt-4 flex flex-wrap gap-3"><input autoFocus className="ui-input min-w-64 flex-1" placeholder="Ticket number, e.g. 1452332B-AE9" value={ticketCode} onChange={(e) => setTicketCode(e.target.value)} onKeyDown={(e) => e.key === "Enter" && checkIn()} /><button onClick={() => checkIn()} className="ui-button ui-button-primary">Check in</button></div> : <><TicketCameraScanner onScan={checkIn} /><button type="button" onClick={() => imageInputRef.current?.click()} className="ui-button ui-button-secondary mt-3"><Camera className="h-4 w-4" />Take QR photo</button><input ref={imageInputRef} type="file" accept="image/*" capture="environment" onChange={decodeCameraPhoto} className="hidden" /></>}<canvas ref={canvasRef} className="hidden" />{offlineQueue.length > 0 && <p className="mt-3 text-sm font-semibold text-amber-700">{offlineQueue.length} offline scan{offlineQueue.length === 1 ? "" : "s"} pending server validation. Do not treat pending scans as confirmed entry.</p>}{checkInResult && <div role="status" aria-live="assertive" className={`mt-4 rounded-2xl p-5 text-lg font-black ${checkInResult.status === "ADMITTED" ? "bg-emerald-100 text-emerald-800" : checkInResult.status === "ALREADY_USED" ? "bg-amber-100 text-amber-800" : "bg-rose-100 text-rose-800"}`}><p>{checkInResult.status === "ADMITTED" ? "ADMITTED" : checkInResult.status === "ALREADY_USED" ? `ALREADY USED${checkInResult.checkedInAt ? ` · ${new Date(checkInResult.checkedInAt).toLocaleString("en-KE", { timeZone: "Africa/Nairobi" })}` : ""}` : checkInResult.status === "VOIDED" ? "VOIDED" : "UNPAID"}</p>{checkInResult.status === "UNPAID" && <div className="mt-3 flex flex-wrap gap-2"><input aria-label="M-Pesa phone number" type="tel" value={paymentPhone} onChange={(event) => setPaymentPhone(event.target.value)} className="ui-input bg-white" placeholder="07XX XXX XXX" /><button type="button" onClick={sendPaymentPrompt} className="ui-button ui-button-primary">Send payment prompt</button></div>}</div>}{message && <p role="status" aria-live="polite" className={`mt-3 text-sm font-semibold ${checkInResult?.status === "ADMITTED" ? "text-emerald-700" : checkInResult?.status === "ALREADY_USED" ? "text-amber-700" : checkInResult ? "text-rose-700" : "text-slate-700"}`}>{message}</p>}</section>
    {data && <><div className="mt-6 grid gap-4 sm:grid-cols-3">{[["Issued", data.counts.issued], ["Checked in", data.counts.checkedIn], ["Remaining", data.counts.remaining]].map(([label, value]) => <div key={label} className="rounded-2xl border border-slate-200 bg-white p-5"><p className="text-xs uppercase text-slate-400">{label}</p><p className="mt-2 text-3xl font-bold text-slate-900">{value}</p></div>)}</div>
      {data.canIssuePhysicalTickets && <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5"><h2 className="font-bold text-slate-900">Generate physical tickets</h2><p className="mt-1 text-sm text-slate-500">Each batch creates new unique ticket codes, saves them for gate verification, and reserves event capacity. Every PDF uses A4 pages with 10 tickets per page. Generate another batch when you need more physical tickets.</p><div className="mt-4 flex flex-wrap gap-x-6 gap-y-4">{data.ticketTiers?.map((tier) => <TicketSheetDownloadButton key={tier.id} eventId={eventId} tierId={tier.id} eventTitle={data.event.title || "event"} tierName={tier.name || "tickets"} />)}</div>{!data.ticketTiers?.length && <p className="mt-3 text-sm text-slate-500">This event has no active ticket types.</p>}</section>}
      <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white"><div className="border-b p-4 font-bold"><Users className="mr-2 inline h-5 w-5" />Attendee list</div><div className="max-h-[480px] overflow-auto"><table className="w-full text-left text-sm"><thead className="sticky top-0 bg-slate-50"><tr><th className="p-3">Attendee</th><th className="p-3">Tier</th><th className="p-3">Ticket</th><th className="p-3">Status</th><th className="p-3">PDF</th></tr></thead><tbody>{data.tickets.map((ticket) => <tr className="border-t" key={ticket.ticketCode}><td className="p-3">{ticket.attendeeName || ticket.attendeeEmail || "Guest"}</td><td className="p-3">{ticket.tier?.name}</td><td className="p-3 font-mono">{ticket.ticketCode}</td><td className="p-3">{ticket.status}</td><td className="p-3"><TicketDownloadButton ticketCode={ticket.ticketCode} /></td></tr>)}</tbody></table></div></section></>}
  </main>;
}
