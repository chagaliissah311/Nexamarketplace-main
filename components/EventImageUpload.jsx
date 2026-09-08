"use client";

import { useId, useState } from "react";
import Image from "next/image";
import { uploadToImageKit } from "@/lib/imageKitClientUpload";
import { validateUploadFile } from "@/lib/mediaUploadValidation";

export default function EventImageUpload({ value, onChange, uploading, onUploadingChange, disabled = false }) {
  const id = useId();
  const [error, setError] = useState("");

  async function selectImage(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError("");
    const validation = validateUploadFile(file, { fieldName: "Hero image" });
    if (!validation.ok) return setError(validation.error);
    onUploadingChange(true);
    try {
      const uploaded = await uploadToImageKit(file, "/events/images");
      onChange(uploaded.url);
    } catch (err) {
      setError(err.message || "Image upload failed. Please try again.");
    } finally {
      onUploadingChange(false);
    }
  }

  return <div className="space-y-2">
    <label htmlFor={id} className="ui-label">Hero image</label>
    <input id={id} type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" disabled={disabled || uploading} onChange={selectImage} aria-describedby={`${id}-help`} className="ui-input file:mr-3 file:rounded-lg file:border-0 file:bg-violet-100 file:px-3 file:py-2 file:font-semibold file:text-violet-700" />
    <p id={`${id}-help`} className="text-xs text-slate-500">Choose an image from your device. JPG, PNG, WebP, GIF or AVIF, up to 10 MB.</p>
    {uploading && <p role="status" className="text-sm text-violet-700">Uploading image… Please wait before saving.</p>}
    {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
    {value && <div className="space-y-2">
      <Image src={value} alt="Event hero preview" width={600} height={300} unoptimized className="h-40 w-full rounded-xl border border-slate-200 object-cover" />
      <button type="button" disabled={disabled || uploading} onClick={() => { onChange(""); setError(""); }} className="text-sm font-semibold text-rose-600">Remove image</button>
    </div>}
  </div>;
}
