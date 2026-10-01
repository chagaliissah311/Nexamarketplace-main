'use client';

import { useState } from "react";
import { CircleAlert, CircleCheck, LoaderCircle } from "lucide-react";

export default function RecurringPlanControls({ planId, status }) {
  const [currentStatus, setCurrentStatus] = useState(status);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  async function updatePlan(action) {
    setIsSaving(true);
    setError("");
    try {
      const response = await fetch(`/api/fundraising/recurring/${encodeURIComponent(planId)}/${action}`, { method: "POST" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Recurring plan could not be updated.");
      setCurrentStatus(result.status);
    } catch (caughtError) {
      setError(caughtError.message);
    } finally {
      setIsSaving(false);
    }
  }

  if (currentStatus === "cancelled") return <span className="text-xs font-semibold text-slate-500">Cancelled</span>;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${currentStatus === "active" ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-800"}`}>{currentStatus === "active" ? "Active" : "Paused"}</span>
      {currentStatus === "paused" ? (
        <button type="button" disabled={isSaving} onClick={() => updatePlan("resume")} className="min-h-9 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60">
          {isSaving ? <LoaderCircle className="animate-spin" size={14} /> : "Resume"}
        </button>
      ) : null}
      <button type="button" disabled={isSaving} onClick={() => updatePlan("cancel")} className="min-h-9 rounded-lg border border-rose-200 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60">
        {isSaving ? <LoaderCircle className="animate-spin" size={14} /> : "Cancel"}
      </button>
      {error ? <span role="alert" className="flex w-full items-center gap-1 text-xs text-rose-700"><CircleAlert size={13} />{error}</span> : null}
      {!error && isSaving ? <span className="sr-only"><CircleCheck size={13} /></span> : null}
    </div>
  );
}