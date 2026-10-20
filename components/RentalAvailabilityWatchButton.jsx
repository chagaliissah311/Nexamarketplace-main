"use client";

import { useState } from "react";

export default function RentalAvailabilityWatchButton({ rentalId }) {
  const [state, setState] = useState({ loading: false, message: "", error: "" });

  async function subscribe() {
    setState({ loading: true, message: "", error: "" });
    try {
      const response = await fetch(`/api/rentals/${encodeURIComponent(rentalId)}/availability-watch`, { method: "POST" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save your request.");
      setState({ loading: false, message: data.message, error: "" });
    } catch (error) {
      setState({ loading: false, message: "", error: error.message || "Could not save your request." });
    }
  }

  return (
    <div>
      <button type="button" onClick={subscribe} disabled={state.loading || Boolean(state.message)} className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-60" aria-label="Notify me when this rental is available">
        {state.loading ? "Saving…" : state.message ? "Notification requested" : "Notify me when available"}
      </button>
      {state.message && <p role="status" className="mt-2 text-xs text-green-700">{state.message}</p>}
      {state.error && <p role="alert" className="mt-2 text-xs text-red-600">{state.error}</p>}
    </div>
  );
}
