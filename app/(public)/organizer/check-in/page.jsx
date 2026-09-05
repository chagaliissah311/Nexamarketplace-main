"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, Download, QrCode, RefreshCw, Users, WifiOff } from "lucide-react";
import jsQR from "jsqr";

export default function OrganizerCheckInPage() {
  const [eventId, setEventId] = useState("");
  const [ticketCode, setTicketCode] = useState("");
  const [data, setData] = useState(null);
  const [message, setMessage] = useState("");
  const [scanning, setScanning] = useState(false);
  const [offlineQueue, setOfflineQueue] = useState([]);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const canvasRef = useRef(null);
  const scanFrameRef = useRef(null);
  const imageInputRef = useRef(null);
  const load = useCallback(async () => {
    if (!eventId) return;
    const response = await fetch(`/api/events/check-in?eventId=${encodeURIComponent(eventId)}`);
    const payload = await response.json();
    if (response.ok) { setData(payload); localStorage.setItem(`nexa-attendees-${eventId}`, JSON.stringify(payload)); }
    else setMessage(payload.error);
  }, [eventId]);
  useEffect(() => { if (eventId) { load(); setOfflineQueue(JSON.parse(localStorage.getItem(`nexa-checkin-queue-${eventId}`) || "[]")); } }, [eventId, load]);
  useEffect(() => () => { streamRef.current?.getTracks().forEach((track) => track.stop()); if (scanFrameRef.current) cancelAnimationFrame(scanFrameRef.current); }, []);
  const storeQueue = (queue) => { setOfflineQueue(queue); localStorage.setItem(`nexa-checkin-queue-${eventId}`, JSON.stringify(queue)); };
  const extractCode = (value) => String(value || "").trim().split("/").filter(Boolean).at(-1);
  async function checkIn(codeValue = ticketCode, fromQueue = false) {
    setMessage("");
    const code = extractCode(codeValue);
    if (!code) return;
    try {
      const response = await fetch("/api/events/check-in", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ticketCode: code }) });
      const payload = await response.json();
      setMessage(response.ok ? `Checked in: ${payload.ticket.ticketCode}` : payload.error);
      if (response.ok) { setTicketCode(""); if (!fromQueue) load(); return true; }
      return false;
    } catch {
      if (fromQueue) return false;
      if (!eventId) return setMessage("Load an event before using offline check-in.");
      const queue = [...offlineQueue.filter((item) => item.ticketCode !== code), { ticketCode: code, queuedAt: new Date().toISOString() }];
      storeQueue(queue); setTicketCode(""); setMessage(`${code} queued offline. Entry is pending server validation.`); return false;
    }
  }
  async function syncQueue() { if (!navigator.onLine) return setMessage("Still offline. Connect to sync queued scans."); const remaining = []; let synced = 0; for (const item of offlineQueue) { if (await checkIn(item.ticketCode, true)) synced += 1; else remaining.push(item); } storeQueue(remaining); await load(); setMessage(`${synced} offline scan${synced === 1 ? "" : "s"} validated; ${remaining.length} still pending.`); }
  function stopCamera() { streamRef.current?.getTracks().forEach((track) => track.stop()); streamRef.current = null; if (scanFrameRef.current) cancelAnimationFrame(scanFrameRef.current); setScanning(false); }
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
  async function startCamera() {
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("Live camera is unavailable in this browser");
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
      streamRef.current = stream;
      videoRef.current.srcObject = stream;
      await videoRef.current.play();
      setScanning(true);
      setMessage("Camera active. Point it at the buyer's QR code.");
      const canvas = canvasRef.current;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      const scan = () => {
        if (!videoRef.current || !streamRef.current) return;
        if (videoRef.current.readyState >= 2) {
          const scale = Math.min(1, 640 / videoRef.current.videoWidth);
          canvas.width = Math.max(1, Math.round(videoRef.current.videoWidth * scale));
          canvas.height = Math.max(1, Math.round(videoRef.current.videoHeight * scale));
          context.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
          const result = jsQR(context.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height, { inversionAttempts: "attemptBoth" });
          if (result?.data) { stopCamera(); checkIn(result.data); return; }
        }
        scanFrameRef.current = requestAnimationFrame(scan);
      };
      scan();
    } catch (error) { stopCamera(); setMessage(`Camera could not start (${error?.name || "error"}): ${error?.message || "check browser camera permissions"}. Use Take QR photo or enter the ticket number manually.`); }
  }
  function openOffline() { const cached = localStorage.getItem(`nexa-attendees-${eventId}`); if (cached) { setData(JSON.parse(cached)); setMessage("Showing the last offline attendee snapshot."); } }
  return <main className="mx-auto max-w-6xl px-4 py-10 text-slate-700">
    <p className="text-xs font-bold uppercase tracking-widest text-violet-600">Event operations</p><h1 className="mt-2 text-3xl font-bold text-slate-900">Check-in desk</h1><p className="mt-2 text-sm text-slate-500">Enter or scan the ticket number printed on the buyer&apos;s ticket. Staff access is enforced and every ticket can be accepted only once.</p>
    <div className="mt-6 flex flex-wrap gap-3"><input className="ui-input max-w-md" placeholder="Event ID" value={eventId} onChange={(e) => setEventId(e.target.value)} /><button onClick={load} className="ui-button ui-button-secondary"><RefreshCw className="h-4 w-4" />Load</button><button onClick={openOffline} className="ui-button ui-button-secondary">Offline snapshot</button>{eventId && <a className="ui-button ui-button-secondary" href={`/api/events/check-in?eventId=${encodeURIComponent(eventId)}&format=csv`}><Download className="h-4 w-4" />Attendee CSV</a>}{offlineQueue.length > 0 && <button onClick={syncQueue} className="ui-button ui-button-secondary"><WifiOff className="h-4 w-4" />Sync {offlineQueue.length} pending</button>}</div>
    <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5"><h2 className="font-bold text-slate-900"><QrCode className="mr-2 inline h-5 w-5" />Check ticket number</h2><div className="mt-4 flex flex-wrap gap-3"><input autoFocus className="ui-input min-w-64 flex-1" placeholder="Ticket number, e.g. 1452332B-AE9" value={ticketCode} onChange={(e) => setTicketCode(e.target.value)} onKeyDown={(e) => e.key === "Enter" && checkIn()} /><button onClick={() => checkIn()} className="ui-button ui-button-primary">Check in</button><button onClick={scanning ? stopCamera : startCamera} className="ui-button ui-button-secondary"><Camera className="h-4 w-4" />{scanning ? "Stop camera" : "Scan camera"}</button><button onClick={() => imageInputRef.current?.click()} className="ui-button ui-button-secondary"><Camera className="h-4 w-4" />Take QR photo</button><input ref={imageInputRef} type="file" accept="image/*" capture="environment" onChange={decodeCameraPhoto} className="hidden" /></div><video ref={videoRef} muted playsInline className={`${scanning ? "mt-4 block" : "hidden"} max-h-80 w-full rounded-xl bg-black object-contain`} /><canvas ref={canvasRef} className="hidden" />{offlineQueue.length > 0 && <p className="mt-3 text-sm font-semibold text-amber-700">{offlineQueue.length} offline scan{offlineQueue.length === 1 ? "" : "s"} pending server validation. Do not treat pending scans as confirmed entry.</p>}{message && <p className="mt-3 text-sm font-semibold">{message}</p>}</section>
    {data && <><div className="mt-6 grid gap-4 sm:grid-cols-3">{[["Issued", data.counts.issued], ["Checked in", data.counts.checkedIn], ["Remaining", data.counts.remaining]].map(([label, value]) => <div key={label} className="rounded-2xl border border-slate-200 bg-white p-5"><p className="text-xs uppercase text-slate-400">{label}</p><p className="mt-2 text-3xl font-bold text-slate-900">{value}</p></div>)}</div>
      <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white"><div className="border-b p-4 font-bold"><Users className="mr-2 inline h-5 w-5" />Attendee list</div><div className="max-h-[480px] overflow-auto"><table className="w-full text-left text-sm"><thead className="sticky top-0 bg-slate-50"><tr><th className="p-3">Attendee</th><th className="p-3">Tier</th><th className="p-3">Ticket</th><th className="p-3">Status</th></tr></thead><tbody>{data.tickets.map((ticket) => <tr className="border-t" key={ticket.ticketCode}><td className="p-3">{ticket.attendeeName || ticket.attendeeEmail || "Guest"}</td><td className="p-3">{ticket.tier?.name}</td><td className="p-3 font-mono">{ticket.ticketCode}</td><td className="p-3">{ticket.status}</td></tr>)}</tbody></table></div></section></>}
  </main>;
}
