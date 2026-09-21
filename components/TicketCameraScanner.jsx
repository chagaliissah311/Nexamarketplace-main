"use client";

import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";

export default function TicketCameraScanner({ onScan, disabled = false }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const frameRef = useRef(null);
  const generation = useRef(0);
  const [status, setStatus] = useState("idle");
  const [message, setMessage] = useState("");

  function release() {
    generation.current += 1;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (frameRef.current != null) cancelAnimationFrame(frameRef.current);
    frameRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }
  useEffect(() => () => release(), []);

  async function start() {
    release();
    const attempt = generation.current;
    setStatus("starting");
    setMessage("Allow camera access when your browser asks.");
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("Open this page over HTTPS in a browser with camera support.");
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      if (attempt !== generation.current) { stream.getTracks().forEach((track) => track.stop()); return; }
      streamRef.current = stream;
      const video = videoRef.current;
      video.srcObject = stream;
      await video.play();
      if (attempt !== generation.current) return;
      setStatus("scanning");
      setMessage("Hold the ticket QR code inside the camera view.");
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) throw new Error("This browser cannot read camera frames. Use a QR photo or ticket code.");
      let lastScan = 0;
      const scan = (time) => {
        if (attempt !== generation.current) return;
        try {
          if (time - lastScan >= 150 && video.readyState >= 2 && video.videoWidth) {
            lastScan = time;
            const scale = Math.min(1, 960 / video.videoWidth);
            canvas.width = Math.round(video.videoWidth * scale);
            canvas.height = Math.round(video.videoHeight * scale);
            context.drawImage(video, 0, 0, canvas.width, canvas.height);
            const result = jsQR(context.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height, { inversionAttempts: "attemptBoth" });
            if (result?.data) {
              release();
              setStatus("idle");
              setMessage("QR captured. Check the validation result below before admitting the attendee.");
              onScan(result.data);
              return;
            }
          }
          frameRef.current = requestAnimationFrame(scan);
        } catch {
          release(); setStatus("idle"); setMessage("Unable to read this camera. Try a QR photo or enter the ticket code.");
        }
      };
      frameRef.current = requestAnimationFrame(scan);
    } catch (error) {
      if (attempt !== generation.current) return;
      release(); setStatus("idle");
      setMessage(error.name === "NotAllowedError" ? "Camera access was denied. Allow it in your browser settings, or enter the ticket code." : error.name === "NotFoundError" ? "No camera found. Use a QR photo or enter the ticket code." : error.message || "Camera could not start. Try a QR photo or ticket code.");
    }
  }

  return <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
    <video ref={videoRef} muted playsInline autoPlay aria-label="Ticket QR camera preview" className="aspect-video max-h-80 w-full rounded-xl bg-slate-950 object-contain" />
    <div className="mt-3 flex flex-wrap gap-3">
      <button type="button" disabled={disabled || status !== "idle"} onClick={start} className="ui-button ui-button-primary">{status === "starting" ? "Starting camera..." : status === "scanning" ? "Scanning..." : "Start camera"}</button>
      {status !== "idle" && <button type="button" onClick={() => { release(); setStatus("idle"); setMessage("Camera stopped."); }} className="ui-button ui-button-secondary">Stop camera</button>}
    </div>
    <p role="status" className="mt-3 text-sm text-slate-600">{message || "Scan the QR code on a printed ticket or the buyer’s phone."}</p>
  </div>;
}
