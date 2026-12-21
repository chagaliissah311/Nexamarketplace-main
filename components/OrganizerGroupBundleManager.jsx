"use client";

import { useEffect, useState } from "react";

const emptyForm = (eventId = "") => ({ eventId, tierId: "", price: "", capacity: "", saleEndsAt: "", isActive: false });

export default function OrganizerGroupBundleManager({ events = [], onChanged }) {
  const [form, setForm] = useState(() => emptyForm(events[0]?.id || ""));
  const [message, setMessage] = useState("");
  const event = events.find((item) => item.id === form.eventId);
  const bundles = (event?.ticketTiers || []).filter((tier) => tier.isGroupBundle);

  useEffect(() => {
    if (!events.some((item) => item.id === form.eventId)) {
      setForm(emptyForm(events[0]?.id || ""));
    }
  }, [events, form.eventId]);

  function editBundle(tier) {
    setForm({
      eventId: event.id,
      tierId: tier.id,
      price: String(tier.price),
      capacity: tier.capacity == null ? "" : String(tier.capacity),
      saleEndsAt: tier.saleEndsAt ? new Date(tier.saleEndsAt).toISOString().slice(0, 16) : "",
      isActive: Boolean(tier.isActive),
    });
    setMessage("");
  }

  async function saveBundle(event) {
    event.preventDefault();
    setMessage("");
    const response = await fetch("/api/organizer/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "tier",
        eventId: form.eventId,
        ...(form.tierId ? { tierId: form.tierId } : {}),
        isGroupBundle: true,
        isActive: form.isActive,
        name: "Group Bundle - Buy 4 Get 1 Free",
        description: "One bundle includes 5 event passes; pay for 4.",
        price: form.price,
        capacity: form.capacity,
        saleEndsAt: form.saleEndsAt || null,
      }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      setMessage(result.error || "Unable to save group bundle.");
      return;
    }
    setMessage(form.tierId ? "Group bundle updated." : "Group bundle created hidden.");
    setForm(emptyForm(form.eventId));
    await onChanged?.();
  }

  return (
    <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="font-bold text-slate-900">Group ticket bundle</h2>
      <p className="mt-1 text-sm text-slate-600">Buy 4, get 1 free. One bundle is 5 admissions; capacity is measured in individual passes.</p>
      <form onSubmit={saveBundle} className="mt-4 grid gap-3 md:grid-cols-4">
        <label className="ui-label">Event
          <select required className="ui-input" value={form.eventId} onChange={(event) => setForm((current) => ({ ...emptyForm(event.target.value) }))}>
            {events.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
          </select>
        </label>
        <label className="ui-label">Package price (KES)
          <input required type="number" min="0.01" step="0.01" className="ui-input" value={form.price} onChange={(event) => setForm((current) => ({ ...current, price: event.target.value }))} />
        </label>
        <label className="ui-label">Capacity (passes)
          <input type="number" min="0" step="1" className="ui-input" placeholder="Unlimited" value={form.capacity} onChange={(event) => setForm((current) => ({ ...current, capacity: event.target.value }))} />
        </label>
        <label className="ui-label">Sales end
          <input type="datetime-local" className="ui-input" value={form.saleEndsAt} onChange={(event) => setForm((current) => ({ ...current, saleEndsAt: event.target.value }))} />
        </label>
        <label className="flex items-center gap-2 text-sm font-medium text-slate-700 md:col-span-2">
          <input type="checkbox" checked={form.isActive} onChange={(event) => setForm((current) => ({ ...current, isActive: event.target.checked }))} />
          Visible and available to buyers
        </label>
        <p className="text-sm text-slate-600 md:col-span-2">Maximum 5 bundles per checkout. Bundle is hidden until enabled.</p>
        <div className="flex gap-2 md:col-span-4">
          <button className="ui-button ui-button-primary" disabled={!events.length}>{form.tierId ? "Save bundle" : "Create bundle"}</button>
          {form.tierId && <button type="button" className="ui-button ui-button-secondary" onClick={() => setForm(emptyForm(form.eventId))}>Cancel edit</button>}
        </div>
      </form>
      {message && <p role="status" className="mt-3 text-sm font-semibold">{message}</p>}
      {bundles.length > 0 && <div className="mt-5 space-y-2">
        {bundles.map((tier) => <div key={tier.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <div><p className="font-semibold text-slate-900">{tier.name}</p><p className="text-xs text-slate-600">KES {Number(tier.price).toLocaleString()} per bundle · {tier.soldCount} passes sold · {tier.isActive ? "Visible" : "Hidden"}</p></div>
          <button type="button" className="ui-button ui-button-secondary" onClick={() => editBundle(tier)}>Edit</button>
        </div>)}
      </div>}
    </section>
  );
}