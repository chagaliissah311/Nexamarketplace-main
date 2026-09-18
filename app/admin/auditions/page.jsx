"use client";

import { useEffect, useState } from "react";

const statuses = ["PENDING", "SHORTLISTED", "CONFIRMED", "REJECTED"];

export default function AdminAuditionsPage() {
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  async function load() {
    setLoading(true);
    const response = await fetch("/api/admin/auditions", { cache: "no-store" });
    const payload = await response.json().catch(() => ({}));
    setApplications(payload.applications || []);
    if (!response.ok) setMessage(payload.error || "Unable to load audition applications.");
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  async function changeStatus(applicationId, status) {
    const response = await fetch("/api/admin/auditions", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ applicationId, status }) });
    const payload = await response.json().catch(() => ({}));
    setMessage(response.ok ? "Application status updated." : payload.error || "Unable to update application.");
    if (response.ok) setApplications((current) => current.map((application) => application.id === applicationId ? { ...application, status } : application));
  }

  return <main className="mx-auto max-w-7xl px-4 py-10 text-slate-700">
    <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-600">Administration</p><h1 className="mt-2 text-3xl font-bold text-slate-900">Audition applications</h1><p className="mt-2 text-sm text-slate-500">Review performers and shortlist them without changing event ticket records.</p></div><button className="ui-button ui-button-secondary" onClick={load}>Refresh</button></div>
    {message && <p className="mt-4 text-sm font-semibold text-slate-700">{message}</p>}
    <div className="mt-8 overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">{loading ? <p className="p-6 text-slate-500">Loading applications...</p> : <table className="min-w-full text-left text-sm"><thead className="border-b border-slate-200 bg-slate-50"><tr><th className="p-4">Performer</th><th className="p-4">Event</th><th className="p-4">Audition time</th><th className="p-4">Performance</th><th className="p-4">Status</th></tr></thead><tbody>{applications.map((application) => <tr key={application.id} className="border-b border-slate-100 align-top"><td className="p-4"><p className="font-semibold text-slate-900">{application.applicantName}</p><p className="text-slate-500">{application.applicantEmail}</p>{application.phone && <p className="text-slate-500">{application.phone}</p>}<p className="mt-2 max-w-xs text-slate-600">{application.bio}</p>{application.videoUrl && <a className="mt-2 block text-violet-700 hover:underline" href={application.videoUrl.startsWith("r2:") ? `/api/admin/auditions/video?fileId=${encodeURIComponent(application.videoUrl)}` : application.videoUrl} target="_blank" rel="noreferrer">Open video</a>}</td><td className="p-4 font-medium">{application.event?.title || "Unknown event"}</td><td className="p-4">{application.slot ? <><p>{new Date(application.slot.startsAt).toLocaleString()}</p><p className="text-slate-500">Until {new Date(application.slot.endsAt).toLocaleTimeString()}</p></> : "Not assigned"}</td><td className="p-4">{application.performanceType || "-"}<br /><span className="text-slate-500">{application.experienceLevel || ""}</span></td><td className="p-4"><select className="ui-input min-w-36" value={application.status} onChange={(event) => changeStatus(application.id, event.target.value)}>{statuses.map((status) => <option key={status}>{status}</option>)}</select></td></tr>)}{!applications.length && <tr><td colSpan="5" className="p-8 text-center text-slate-500">No audition applications yet.</td></tr>}</tbody></table>}</div>
  </main>;
}
