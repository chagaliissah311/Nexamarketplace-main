"use client";

import { useEffect, useRef, useState } from "react";

export default function StoreIdentityPhotos({ value, onChange, disabled }) {
  const video = useRef(null);
  const stream = useRef(null);
  const requestId = useRef(0);
  const [active, setActive] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState("");

  function stop() {
    requestId.current += 1;
    stream.current?.getTracks().forEach(track => track.stop());
    stream.current = null;
    setActive(false);
    setStarting(false);
  }

  useEffect(() => () => {
    requestId.current += 1;
    stream.current?.getTracks().forEach(track => track.stop());
  }, []);

  useEffect(() => {
    if (disabled) {
      requestId.current += 1;
      stream.current?.getTracks().forEach(track => track.stop());
      stream.current = null;
      setActive(false);
      setStarting(false);
    }
  }, [disabled]);

  useEffect(() => {
    if (!value.face) { setPreview(""); return; }
    const url = URL.createObjectURL(value.face);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [value.face]);

  async function start() {
    setError("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Camera access requires HTTPS and a supported browser. Open this page in your phone's browser.");
      return;
    }
    stop();
    const id = ++requestId.current;
    setStarting(true);
    try {
      const media = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 720 }, height: { ideal: 720 } }, audio: false });
      if (id !== requestId.current) { media.getTracks().forEach(track => track.stop()); return; }
      stream.current = media;
      video.current.srcObject = media;
      await video.current.play();
      if (id !== requestId.current) return;
      setActive(true);
    } catch {
      if (id !== requestId.current) return;
      stop();
      setError("Could not open your camera. Allow camera permission, close other camera apps, then try again.");
    } finally {
      if (id === requestId.current) setStarting(false);
    }
  }

  function capture() {
    const source = video.current;
    if (!source?.videoWidth) { setError("Wait for the camera image, then try again."); return; }
    const canvas = document.createElement("canvas");
    const id = requestId.current;
    canvas.width = source.videoWidth;
    canvas.height = source.videoHeight;
    canvas.getContext("2d").drawImage(source, 0, 0);
    canvas.toBlob(blob => {
      if (id !== requestId.current) return;
      if (!blob) { setError("Could not capture your photo. Please try again."); return; }
      onChange({ ...value, face: new File([blob], "face-photo.jpg", { type: "image/jpeg" }) });
      stop();
    }, "image/jpeg", 0.9);
  }

  function selectPhoto(kind, file) {
    if (file && (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024)) {
      setError("ID photos must be JPG, PNG or WebP and no larger than 5 MB.");
      onChange({ ...value, [kind]: null });
      return;
    }
    setError("");
    onChange({ ...value, [kind]: file || null });
  }

  return <fieldset disabled={disabled} className="mt-6 w-full max-w-lg space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-5">
    <legend className="px-1 text-lg font-semibold text-slate-800">Identity photos</legend>
    <p className="text-sm">Take a clear face photo with your camera and upload both sides of your ID. These private photos are used by administrators to review your store application.</p>
    <div className="overflow-hidden rounded-xl bg-slate-900">
      <video ref={video} muted playsInline aria-label="Live face camera" className={`aspect-square w-full object-cover ${active || starting ? "" : "hidden"}`} />
      {/* A local camera blob cannot use the image optimization service. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {preview && !active && !starting && <img src={preview} alt="Your captured face photo" className="aspect-square w-full object-cover" />}
    </div>
    <p className="text-sm">Face the camera in good light. Keep your whole face visible without sunglasses.</p>
    <div className="flex flex-wrap gap-2">
      {!active && <button type="button" disabled={starting || disabled} onClick={start} className="ui-button ui-button-secondary">{starting ? "Opening camera..." : preview ? "Retake face photo" : "Open live camera"}</button>}
      {active && <button type="button" onClick={capture} className="ui-button ui-button-primary">Capture face photo</button>}
      {(active || starting) && <button type="button" onClick={stop} className="ui-button ui-button-secondary">Close camera</button>}
    </div>
    {[["front", "ID front photo"], ["back", "ID back photo"]].map(([kind, label]) => <label key={kind} className="block text-sm font-medium">
      {label}
      <input required type="file" accept="image/jpeg,image/png,image/webp" onChange={event => selectPhoto(kind, event.target.files?.[0])} className="mt-2 block w-full text-sm" />
      {value[kind] && <span className="mt-1 block text-xs text-slate-500">Selected: {value[kind].name}</span>}
    </label>)}
    <p className="text-xs">JPG, PNG or WebP, up to 5 MB each. Camera capture is for manual review; it does not automatically verify identity.</p>
    {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
  </fieldset>;
}
