"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { toast } from "react-hot-toast";
import { uploadToImageKit } from "@/lib/imageKitClientUpload";

const AMENITIES = ["Wi-Fi", "Kitchen", "Washer", "Parking", "Pool", "Air conditioning", "Heating", "Workspace", "TV", "Breakfast", "Pets allowed", "Hot water"];
const EMPTY = { name: "", description: "", location: "", maxGuests: "2", bedrooms: "1", beds: "1", bathrooms: "1", unitName: "Standard room", quantity: "1", checkInTime: "15:00", checkOutTime: "11:00", cancellationPolicy: "FLEXIBLE", amenities: [], houseRules: "", nightlyPrice: "", cleaningFee: "0", minNights: "1", maxNights: "", timezone: "Africa/Nairobi" };

export default function StayListingForm({ productId = null, type = "SHORT_STAY" }) {
  const router = useRouter();
  const [form, setForm] = useState(EMPTY);
  const [photoUrls, setPhotoUrls] = useState([]);
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(Boolean(productId));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!productId) return;
    fetch(`/api/store/stays/${encodeURIComponent(productId)}`, { cache: "no-store" }).then(async (response) => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load listing");
      const { stay } = data;
      const unit = stay.accommodation.units[0];
      setForm({ ...EMPTY, name: stay.name, description: stay.description, location: stay.location || "", maxGuests: String(stay.accommodation.maxGuests), bedrooms: String(stay.bedrooms ?? 0), beds: String(stay.accommodation.beds), bathrooms: String(stay.bathrooms ?? 1), unitName: unit.name, quantity: String(unit.quantity), checkInTime: stay.accommodation.checkInTime || "15:00", checkOutTime: stay.accommodation.checkOutTime || "11:00", cancellationPolicy: stay.accommodation.cancellationPolicy, amenities: stay.accommodation.amenities || [], houseRules: stay.accommodation.houseRules || "", nightlyPrice: String(unit.ratePlan.nightlyPrice), cleaningFee: String(unit.ratePlan.cleaningFee), minNights: String(unit.ratePlan.minNights), maxNights: unit.ratePlan.maxNights == null ? "" : String(unit.ratePlan.maxNights), timezone: stay.accommodation.timezone });
      setPhotoUrls(stay.images || []);
    }).catch((e) => setError(e.message)).finally(() => setLoading(false));
  }, [productId]);

  function update(name, value) { setForm((current) => ({ ...current, [name]: value })); }
  function addFiles(event) {
    const next = [...files, ...Array.from(event.target.files || [])];
    if (next.length + photoUrls.length > 5) { setError("You can add up to 5 photos."); return; }
    if (next.some((file) => !["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 10 * 1024 * 1024)) { setError("Photos must be JPG, PNG, or WebP, up to 10 MB each."); return; }
    setError(""); setFiles(next); event.target.value = "";
  }
  async function submit(event) {
    event.preventDefault(); setSaving(true); setError("");
    try {
      const uploaded = await Promise.all(files.map((file) => uploadToImageKit(file, "/rentals/images")));
      const payload = { ...form, type, unitName: type === "HOTEL" ? form.unitName : "Entire place", quantity: Number(form.quantity), maxGuests: Number(form.maxGuests), bedrooms: Number(form.bedrooms), beds: Number(form.beds), bathrooms: Number(form.bathrooms), nightlyPrice: form.nightlyPrice, cleaningFee: form.cleaningFee, minNights: Number(form.minNights), maxNights: form.maxNights ? Number(form.maxNights) : null, amenities: form.amenities, images: [...photoUrls, ...uploaded.map((item) => item.url)] };
      const response = await fetch(productId ? `/api/store/stays/${encodeURIComponent(productId)}` : "/api/store/stays", { method: productId ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not save listing");
      toast.success(productId ? "Stay listing updated" : "Stay listing created");
      router.push("/store/rentals/stays"); router.refresh();
    } catch (e) { setError(e.message || "Could not save listing"); }
    finally { setSaving(false); }
  }

  if (loading) return <main className="mx-auto max-w-3xl p-6">Loading listing…</main>;
  const field = (label, name, props = {}) => <label className="block text-sm font-semibold text-slate-700">{label}<input {...props} value={form[name]} onChange={(event) => update(name, event.target.value)} className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-sm font-normal" /></label>;
  return <main className="mx-auto max-w-3xl px-4 py-8">
    <Link href="/store/rentals/stays" className="text-sm text-slate-500 underline">Back to stays</Link>
    <h1 className="mt-4 text-2xl font-black text-slate-800">{productId ? "Edit stay listing" : type === "HOTEL" ? "List a hotel room type" : "List a whole place"}</h1>
    <p className="mt-1 text-sm text-slate-500">Guests book by the night. Prices, holds and availability are checked on the server.</p>
    <form onSubmit={submit} className="mt-5 space-y-5 rounded-2xl border bg-white p-4 shadow-xs sm:p-6">
      {field("Listing title", "name", { required: true, maxLength: 120, placeholder: "Quiet two-bedroom home near town" })}
      {field("Location", "location", { required: true, maxLength: 180, placeholder: "Town or neighborhood" })}
      {type === "HOTEL" ? <div className="grid grid-cols-2 gap-3">{field("Room type name", "unitName", { required: true, maxLength: 100, placeholder: "Standard double" })}{field("Rooms in this type", "quantity", { required: true, type: "number", min: 1, max: 10000 })}</div> : field("Number of units available", "quantity", { required: true, type: "number", min: 1, max: 10000 })}
      <label className="block text-sm font-semibold text-slate-700">Description<textarea required maxLength={5000} rows={4} value={form.description} onChange={(event) => update("description", event.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 p-3 text-sm font-normal" /></label>
      <section><h2 className="font-bold">Photos</h2><div className="mt-2 flex flex-wrap gap-3">{photoUrls.map((url, index) => <div key={url} className="relative h-20 w-20"><Image src={url} alt={`Stay photo ${index + 1}`} fill sizes="80px" className="rounded-lg object-cover" /><button type="button" aria-label={`Remove photo ${index + 1}`} onClick={() => setPhotoUrls(photoUrls.filter((_, i) => i !== index))} className="absolute -right-2 -top-2 rounded-full bg-slate-900 px-2 text-white">×</button></div>)}{files.map((file, index) => <div key={`${file.name}-${index}`} className="flex h-20 w-20 items-center justify-center rounded-lg border p-1 text-center text-[10px]">{file.name}</div>)}</div><label className="mt-3 inline-flex min-h-11 cursor-pointer items-center rounded-xl border px-4 text-sm">Add photos<input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={addFiles} className="sr-only" /></label></section>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{field("Max guests", "maxGuests", { required: true, type: "number", min: 1, max: 50 })}{field("Bedrooms", "bedrooms", { required: true, type: "number", min: 0, max: 50 })}{field("Beds", "beds", { required: true, type: "number", min: 1, max: 100 })}{field("Bathrooms", "bathrooms", { required: true, type: "number", min: 1, max: 50 })}</div>
      <div className="grid grid-cols-2 gap-3">{field("Check-in time", "checkInTime", { required: true, type: "time" })}{field("Check-out time", "checkOutTime", { required: true, type: "time" })}</div>
      <label className="block text-sm font-semibold text-slate-700">Cancellation policy<select value={form.cancellationPolicy} onChange={(event) => update("cancellationPolicy", event.target.value)} className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-sm font-normal"><option value="FLEXIBLE">Flexible</option><option value="MODERATE">Moderate</option><option value="STRICT">Strict</option></select></label>
      <fieldset><legend className="text-sm font-bold">Amenities</legend><div className="mt-2 flex flex-wrap gap-2">{AMENITIES.map((amenity) => <label key={amenity} className="flex min-h-10 items-center gap-2 rounded-lg border px-3 text-xs"><input type="checkbox" checked={form.amenities.includes(amenity)} onChange={(event) => update("amenities", event.target.checked ? [...form.amenities, amenity] : form.amenities.filter((item) => item !== amenity))} />{amenity}</label>)}</div></fieldset>
      <label className="block text-sm font-semibold text-slate-700">House rules<textarea maxLength={3000} rows={3} value={form.houseRules} onChange={(event) => update("houseRules", event.target.value)} placeholder="Quiet hours, smoking, visitors…" className="mt-1 w-full rounded-xl border border-slate-300 p-3 text-sm font-normal" /></label>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{field("Nightly price (KES)", "nightlyPrice", { required: true, type: "number", min: "0.01", step: "0.01" })}{field("Cleaning fee (KES)", "cleaningFee", { required: true, type: "number", min: "0", step: "0.01" })}{field("Minimum nights", "minNights", { required: true, type: "number", min: 1, max: 365 })}{field("Maximum nights (optional)", "maxNights", { type: "number", min: form.minNights, max: 365 })}</div>
      <label className="block text-sm font-semibold text-slate-700">Accommodation timezone<input value={form.timezone} onChange={(event) => update("timezone", event.target.value)} required maxLength={80} placeholder="Africa/Nairobi" className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-sm font-normal" /></label>
      {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
      <button disabled={saving} className="min-h-12 w-full rounded-xl bg-slate-900 px-4 py-3 font-bold text-white disabled:opacity-60">{saving ? "Saving…" : productId ? "Save changes" : "Publish short stay"}</button>
    </form>
  </main>;
}
