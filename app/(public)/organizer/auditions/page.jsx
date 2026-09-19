"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { localDateTimeToIso, toLocalDateTimeInput } from "@/lib/localDateTime";

const emptySlot = { startsAt: "", endsAt: "", capacity: "1", venue: "" };

export default function OrganizerAuditionsPage() {
  const [events, setEvents] = useState([]);
  const [eventId, setEventId] = useState("__new__");
  const [audition, setAudition] = useState(null);
  const [slots, setSlots] = useState([{ ...emptySlot }]);
  const [form, setForm] = useState({ callingLabel: "", applicationOpenAt: "", applicationCloseAt: "", auditionVenue: "", maxApplicants: "" });
  const [eventForm, setEventForm] = useState({ title: "", description: "", venue: "", startsAt: "", endsAt: "", heroImage: "", supportEmail: "" });
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/organizer/events", { cache: "no-store" })
      .then((response) => response.json())
      .then((payload) => {
        const values = payload.events || [];
        setEvents(values);
        if (values[0]) setEventId(values[0].id);
      })
      .catch(() => setMessage("Unable to load organizer events."))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!eventId || eventId === "__new__") return;
    setAudition(null);
    fetch(`/api/auditions?eventId=${encodeURIComponent(eventId)}`, { cache: "no-store" })
      .then((response) => response.json())
      .then((payload) => {
        const value = payload.audition || null;
        setAudition(value);
        setForm((current) => ({ ...current, applicationOpenAt: toLocalDateTimeInput(value?.applicationOpenAt), applicationCloseAt: toLocalDateTimeInput(value?.applicationCloseAt) }));
      })
      .catch(() => setMessage("Unable to load this audition schedule."));
  }, [eventId]);

  function updateSlot(index, field, value) {
    setSlots((current) => current.map((slot, slotIndex) => slotIndex === index ? { ...slot, [field]: value } : slot));
  }

  async function save(event) {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    if (eventId === "__new__" && (!eventForm.title.trim() || !eventForm.description.trim() || !eventForm.venue.trim())) {
      setSaving(false);
      setMessage("Complete the new event title, description, and venue before publishing.");
      return;
    }
    const slotPayload = slots.map((slot) => ({ ...slot, startsAt: localDateTimeToIso(slot.startsAt), endsAt: localDateTimeToIso(slot.endsAt) }));
    const response = await fetch("/api/auditions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, ...eventForm, applicationOpenAt: localDateTimeToIso(form.applicationOpenAt), applicationCloseAt: localDateTimeToIso(form.applicationCloseAt), startsAt: localDateTimeToIso(eventForm.startsAt) || slotPayload[0]?.startsAt, endsAt: localDateTimeToIso(eventForm.endsAt), createEvent: eventId === "__new__", eventId: eventId === "__new__" ? null : eventId, slots: slotPayload }) });
    const payload = await response.json().catch(() => ({}));
    setSaving(false);
    setMessage(response.ok ? "Audition schedule created." : payload.error || "Unable to create audition schedule.");
    if (response.ok) { setAudition(payload.audition); if (payload.event?.id) setEventId(payload.event.id); }
  }

  async function updateSettings(status) {
    const response = await fetch("/api/auditions", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ eventId, applicationOpenAt: localDateTimeToIso(form.applicationOpenAt), applicationCloseAt: localDateTimeToIso(form.applicationCloseAt), status }) });
    const payload = await response.json().catch(() => ({}));
    setMessage(response.ok ? `Applications ${status === "OPEN" ? "reopened" : "closed"}.` : payload.error || "Unable to update applications.");
    if (response.ok) setAudition((current) => ({ ...current, ...payload.audition }));
  }

  if (loading) return <main className="mx-auto max-w-5xl px-4 py-16 text-slate-500">Loading audition manager...</main>;

  return <main className="mx-auto max-w-5xl px-4 py-10 text-slate-700">
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div><p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-600">Organizer workspace</p><h1 className="mt-2 text-3xl font-bold text-slate-900">Audition schedule</h1><p className="mt-2 text-sm text-slate-500">Create appointment times for performers without changing event tickets.</p></div>
      <Link href="/organizer/dashboard" className="ui-button ui-button-secondary">Back to dashboard</Link>
    </div>

    <>
      <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-7">
        <label className="ui-label">Audition event<select className="ui-input" value={eventId} onChange={(event) => { setEventId(event.target.value); setAudition(null); }}>{<option value="__new__">Create a new audition event</option>}{events.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
        {audition ? <div className="mt-6"><h2 className="font-bold text-slate-900">Published audition times</h2><div className="mt-3 space-y-3">{audition.slots.map((slot) => <div key={slot.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3"><div><p className="font-semibold">{new Date(slot.startsAt).toLocaleString()}</p><p className="text-sm text-slate-500">Until {new Date(slot.endsAt).toLocaleTimeString()} {slot.venue ? `· ${slot.venue}` : ""}</p></div><span className="text-sm font-semibold text-emerald-700">{slot.bookedCount} / {slot.capacity} booked</span></div>)}</div><div className="mt-5 grid gap-3 md:grid-cols-2"><label className="ui-label">Applications open<input type="datetime-local" className="ui-input" value={form.applicationOpenAt} onChange={(event) => setForm({ ...form, applicationOpenAt: event.target.value })} /></label><label className="ui-label">Applications close<input type="datetime-local" className="ui-input" value={form.applicationCloseAt} onChange={(event) => setForm({ ...form, applicationCloseAt: event.target.value })} /></label></div><div className="mt-3 flex flex-wrap gap-2"><button type="button" className="ui-button ui-button-primary" onClick={() => updateSettings("OPEN")}>Reopen applications</button><button type="button" className="ui-button ui-button-secondary" onClick={() => updateSettings("CLOSED")}>Close applications</button></div><p className="mt-4 text-sm text-slate-500">Current status: {audition.status}. Extend the closing time and reopen applications when the deadline has passed.</p></div> : <form onSubmit={save} className="mt-6 space-y-6">
          {eventId === "__new__" && <div className="grid gap-4 rounded-xl border border-violet-200 bg-violet-50/50 p-4 md:grid-cols-2"><p className="text-sm text-violet-900 md:col-span-2">Applications are submitted online. The audition time slots below are the physical audition appointments.</p><label className="ui-label">Event title *<input required className="ui-input" value={eventForm.title} onChange={(event) => setEventForm({ ...eventForm, title: event.target.value })} placeholder="Open Performer Auditions" /></label><label className="ui-label">Banner image URL<input type="url" className="ui-input" value={eventForm.heroImage} onChange={(event) => setEventForm({ ...eventForm, heroImage: event.target.value })} placeholder="https://..." /></label><label className="ui-label md:col-span-2">Description *<textarea required rows="3" className="ui-input" value={eventForm.description} onChange={(event) => setEventForm({ ...eventForm, description: event.target.value })} placeholder="Tell performers what this audition is for." /></label><label className="ui-label">Physical audition venue *<input required className="ui-input" value={eventForm.venue} onChange={(event) => setEventForm({ ...eventForm, venue: event.target.value })} placeholder="Studio 1" /></label><label className="ui-label">Online listing date<input type="datetime-local" className="ui-input" value={eventForm.startsAt} onChange={(event) => setEventForm({ ...eventForm, startsAt: event.target.value })} /><span className="mt-1 block text-xs font-normal text-slate-500">Optional. The public event date uses the earliest physical audition slot.</span></label><label className="ui-label">Event end<input type="datetime-local" className="ui-input" value={eventForm.endsAt} onChange={(event) => setEventForm({ ...eventForm, endsAt: event.target.value })} /></label><label className="ui-label">Support email<input type="email" className="ui-input" value={eventForm.supportEmail} onChange={(event) => setEventForm({ ...eventForm, supportEmail: event.target.value })} /></label></div>}
          <div className="grid gap-4 md:grid-cols-2"><label className="ui-label">Audition title<label><input className="ui-input" value={form.callingLabel} onChange={(event) => setForm({ ...form, callingLabel: event.target.value })} placeholder="Open performer auditions" /></label></label><label className="ui-label">Audition venue<input className="ui-input" value={form.auditionVenue} onChange={(event) => setForm({ ...form, auditionVenue: event.target.value })} placeholder="Studio 1" /></label><label className="ui-label">Applications open<input type="datetime-local" className="ui-input" value={form.applicationOpenAt} onChange={(event) => setForm({ ...form, applicationOpenAt: event.target.value })} /></label><label className="ui-label">Applications close<input type="datetime-local" className="ui-input" value={form.applicationCloseAt} onChange={(event) => setForm({ ...form, applicationCloseAt: event.target.value })} /></label><label className="ui-label">Maximum applicants<input type="number" min="1" className="ui-input" value={form.maxApplicants} onChange={(event) => setForm({ ...form, maxApplicants: event.target.value })} /></label></div>
          <div><div className="flex items-center justify-between gap-3"><h2 className="font-bold text-slate-900">Available audition times</h2><button type="button" className="ui-button ui-button-secondary" onClick={() => setSlots([...slots, { ...emptySlot }])}>Add time</button></div><div className="mt-3 space-y-3">{slots.map((slot, index) => <div key={index} className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 md:grid-cols-[1fr_1fr_120px_1fr_auto]"><input required type="datetime-local" className="ui-input" value={slot.startsAt} onChange={(event) => updateSlot(index, "startsAt", event.target.value)} aria-label="Audition start" /><input required type="datetime-local" className="ui-input" value={slot.endsAt} onChange={(event) => updateSlot(index, "endsAt", event.target.value)} aria-label="Audition end" /><input required type="number" min="1" max="500" className="ui-input" value={slot.capacity} onChange={(event) => updateSlot(index, "capacity", event.target.value)} aria-label="Slot capacity" /><input className="ui-input" value={slot.venue} onChange={(event) => updateSlot(index, "venue", event.target.value)} placeholder="Room or venue" aria-label="Slot venue" />{slots.length > 1 && <button type="button" className="text-sm font-semibold text-rose-600" onClick={() => setSlots(slots.filter((_, slotIndex) => slotIndex !== index))}>Remove</button>}</div>)}</div></div>
          <button disabled={saving} className="ui-button ui-button-primary">{saving ? "Creating schedule..." : "Publish audition schedule"}</button>
        </form>}
        {message && <p className="mt-4 text-sm font-semibold text-slate-700">{message}</p>}
      </section>
    </>
  </main>;
}
