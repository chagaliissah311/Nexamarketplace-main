"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useUser } from "@clerk/nextjs";

const statuses = {
  PENDING: ["Pending review", "Your application has been received and is awaiting review.", "bg-amber-50 text-amber-800"],
  SHORTLISTED: ["Shortlisted", "You have been shortlisted. Your place is awaiting final confirmation; check back for updates.", "bg-violet-50 text-violet-800"],
  CONFIRMED: ["Confirmed", "Your audition place is confirmed. Check your scheduled time and venue below and prepare your performance.", "bg-emerald-50 text-emerald-800"],
  REJECTED: ["Not selected", "Your application was not selected for this audition. You can browse other opportunities.", "bg-rose-50 text-rose-800"],
};

export default function MyAuditionsPage() {
  const { isLoaded, isSignedIn, user } = useUser();
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    if (!isLoaded || !isSignedIn) return;
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError("");
      try {
        const response = await fetch("/api/auditions/applications", { cache: "no-store", signal: controller.signal });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || "Unable to load your auditions.");
        setApplications(payload.applications || []);
      } catch (err) {
        if (!controller.signal.aborted) setError(err.message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    load();
    const update = () => { if (document.visibilityState === "visible") setRefresh((value) => value + 1); };
    const timer = window.setInterval(update, 60000);
    window.addEventListener("focus", update);
    return () => { controller.abort(); window.clearInterval(timer); window.removeEventListener("focus", update); };
  }, [isLoaded, isSignedIn, user?.id, refresh]);

  return <main className="mx-auto max-w-4xl px-4 py-10">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <h1 className="text-3xl font-bold text-slate-900">My auditions</h1>
      <Link href="/events" className="ui-button ui-button-secondary">Browse events</Link>
    </div>
    <p className="mt-3 text-slate-600">Track your application, selection status, and audition arrangements here.</p>
    {!isLoaded ? <p className="mt-8">Loading...</p> : !isSignedIn ? <div className="mt-8 rounded-2xl border border-slate-200 p-6">
      <p>Sign in to see your applications. If you applied as a guest, use an account with the same verified email address you used to apply.</p>
      <Link href="/sign-in?redirect_url=%2Fauditions" className="ui-button ui-button-primary mt-4">Sign in to view auditions</Link>
    </div> : <>
      <p className="mt-3 text-sm text-slate-500">Updates refresh every minute while this page is open. Guest applications appear when their email matches a verified email on your account.</p>
      <button type="button" disabled={loading} onClick={() => setRefresh((value) => value + 1)} className="ui-button ui-button-secondary mt-4">{loading ? "Checking status..." : "Refresh status"}</button>
      {error ? <p role="alert" className="mt-6 text-rose-700">{error}</p> : loading ? <p role="status" className="mt-6 text-slate-500">Loading current applications...</p> : applications.length === 0 ? <p className="mt-8 rounded-2xl border border-slate-200 p-6">No applications found. If you applied with another email, add and verify that email on your account.</p> : <div className="mt-6 space-y-5">{applications.map((application) => {
        const [label, description, color] = statuses[application.status] || [application.status, "Check with the organizer for the next step.", "bg-slate-100 text-slate-700"];
        const venue = application.slot?.venue || application.audition?.auditionVenue || application.event?.venue;
        return <article key={application.id} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3"><h2 className="text-xl font-semibold text-slate-900">{application.event?.title || "Audition"}</h2><span className={`rounded-full px-3 py-1 text-sm font-semibold ${color}`}>{label}</span></div>
          {application.audition?.callingLabel && <p className="mt-1 text-slate-500">{application.audition.callingLabel}</p>}
          <p className="mt-4 text-slate-700">{description}</p>
          <dl className="mt-4 space-y-2 text-sm text-slate-600">
            <div><dt className="font-semibold">{application.status === "REJECTED" ? "Previously requested time" : "Scheduled audition time"}</dt><dd>{application.slot ? `${new Date(application.slot.startsAt).toLocaleString()} – ${new Date(application.slot.endsAt).toLocaleString()}` : "Not assigned yet. Contact the organizer for arrangements."}</dd></div>
            <div><dt className="font-semibold">Venue</dt><dd>{venue || "To be announced"}</dd></div>
            <div><dt className="font-semibold">Applied</dt><dd>{new Date(application.createdAt).toLocaleString()}</dd></div>
            {application.reviewedAt && <div><dt className="font-semibold">Last reviewed</dt><dd>{new Date(application.reviewedAt).toLocaleString()}</dd></div>}
          </dl>
          <p className="mt-2 text-xs text-slate-500">Times are shown in your local timezone.</p>
          <div className="mt-5 flex flex-wrap gap-4 text-sm font-semibold text-violet-700">
            {application.event?.slug && <Link href={`/events/${application.event.slug}`}>View event details</Link>}
            {application.event?.supportEmail && <a href={`mailto:${application.event.supportEmail}`}>Contact organizer</a>}
          </div>
        </article>;
      })}</div>}
    </>}
  </main>;
}
