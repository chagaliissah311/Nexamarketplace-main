'use client';

import Link from "next/link";
import { useUser } from "@clerk/nextjs";
import { signInHref } from "@/lib/authReturn";
import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { format } from "date-fns";
import { createFile as createMp4File } from "mp4box";
import { buildEventPurchaseUrl } from "@/lib/eventPurchase";
import { getYouTubeEmbedUrl, getYouTubeThumbnailUrl } from "@/lib/youtube";
import { BadgeCheck, CalendarDays, CheckCircle2, CircleDollarSign, Clock3, Crown, Download, Ear, Gift, Heart, Map, MapPin, Music, Play, QrCode, Share2, ShieldCheck, Sparkles, Ticket, UserRoundCheck, Users, Utensils, Accessibility, CalendarPlus, ChevronRight } from "lucide-react";

function benefitIcon(value) {
  const text = String(value || "").toLowerCase();
  if (/vip|honour|premium|backstage/.test(text)) return Crown;
  if (/meal|food|drink|catering/.test(text)) return Utensils;
  if (/seat|section|reserved|front/.test(text)) return MapPin;
  if (/music|live|performance|artist/.test(text)) return Music;
  if (/gift|merch|goodie/.test(text)) return Gift;
  if (/secure|guarantee|verified/.test(text)) return ShieldCheck;
  if (/entry|admission|access/.test(text)) return BadgeCheck;
  return Ticket;
}

async function readMp4Duration(file) {
  const buffer = await file.arrayBuffer();
  buffer.fileStart = 0;
  return new Promise((resolve, reject) => {
    const parser = createMp4File();
    parser.onReady = (info) => resolve(info.duration / info.timescale);
    parser.onError = reject;
    parser.appendBuffer(buffer);
    parser.flush();
  });
}

export default function EventDetailPage() {
  const { slug } = useParams();
  const router = useRouter();
  const { isLoaded, isSignedIn } = useUser();
  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [relatedEvents, setRelatedEvents] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [saved, setSaved] = useState(false);
  const [following, setFollowing] = useState(false);
  const [playPromo, setPlayPromo] = useState(false);
  const [applicationForm, setApplicationForm] = useState({ slotId: "", applicantName: "", applicantEmail: "", phone: "", performanceType: "", experienceLevel: "", bio: "", videoUrl: "" });
  const [videoFile, setVideoFile] = useState(null);
  const [validatingVideo, setValidatingVideo] = useState(false);
  const [videoError, setVideoError] = useState("");
  const [applicationMessage, setApplicationMessage] = useState("");
  const [submittingApplication, setSubmittingApplication] = useState(false);
  const [eventQr, setEventQr] = useState(null);
  const [shareStatus, setShareStatus] = useState("");

  useEffect(() => {
    if (!loading && event && isLoaded && window.location.hash === "#audition-application") {
      document.getElementById("audition-application")?.scrollIntoView();
    }
  }, [loading, event, isLoaded, isSignedIn]);

  useEffect(() => {
    async function loadQr() {
      if (!slug) return;
      try {
        const res = await fetch(`/api/events/qr?slug=${encodeURIComponent(slug)}`);
        const payload = await res.json();
        if (res.ok) setEventQr(payload.qrDataUrl || null);
      } catch {
        // non-blocking
      }
    }
    loadQr();
  }, [slug]);

  async function copyEventLink() {
    if (!eventUrl) return;
    try {
      await navigator.clipboard.writeText(eventUrl);
      setShareStatus("Event link copied");
    } catch {
      setShareStatus("Unable to copy link");
    }
  }

  async function shareEvent() {
    if (!eventUrl) return;
    try {
      if (navigator.share) {
        await navigator.share({ title: event?.title || "NexaAfriqa event", url: eventUrl });
      } else {
        await copyEventLink();
      }
    } catch (error) {
      if (error?.name !== "AbortError") setShareStatus("Unable to share event");
    }
  }

  function downloadEventQr() {
    if (!eventQr) return;
    const link = document.createElement("a");
    link.href = eventQr;
    link.download = `${String(event?.title || "event").replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-qr.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setShareStatus("QR downloaded");
  }

  useEffect(() => {
    async function load() {
      if (!slug) return;
      setLoading(true);
      try {
        const campaign = new URLSearchParams(window.location.search).get("utm_campaign");
        const response = await fetch(`/api/events?slug=${encodeURIComponent(slug)}${campaign ? `&utm_campaign=${encodeURIComponent(campaign)}` : ""}`);
        const payload = await response.json();
        setEvent(payload.event || null);
        setPlayPromo(false);
      } catch (error) {
        console.error(error);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [slug]);

  useEffect(() => {
    if (!event) return;
    fetch(`/api/events/preferences?eventId=${encodeURIComponent(event.id)}&storeId=${encodeURIComponent(event.store?.id || "")}`).then((r) => r.json()).then((preference) => { setSaved(Boolean(preference.saved)); setFollowing(Boolean(preference.followed)); });
    fetch("/api/events?status=PUBLISHED&limit=20").then((r) => r.json()).then((payload) => setRelatedEvents((payload.events || []).filter((item) => item.id !== event.id && (!event.category || item.category === event.category)).slice(0, 3)));
    if (event.productId) fetch(`/api/reviews?productId=${event.productId}`).then((r) => r.json()).then((payload) => setReviews(payload.reviews || []));
  }, [event]);

  async function changePreference(action, payload, setActive) {
    const response = await fetch("/api/events/preferences", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, ...payload }) });
    const result = await response.json();
    if (!response.ok) return window.alert(result.error || "Sign in to continue");
    setActive(action === "save" || action === "follow");
  }

  const cheapestTier = useMemo(() => {
    if (!event?.ticketTiers?.length) return null;
    return [...event.ticketTiers].sort((a, b) => Number(a.price) - Number(b.price))[0];
  }, [event]);

  const eventUrl = typeof window !== "undefined" ? window.location.href : "";
  const shareLinks = [
    { label: "WhatsApp", href: `https://wa.me/?text=${encodeURIComponent(`${event?.title || "NexaAfriqa event"} - ${event?.venue || "NexaAfriqa"} ${eventUrl}`)}` },
    { label: "Facebook", href: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(eventUrl)}` },
    { label: "Instagram", href: "https://www.instagram.com/" },
    { label: "X", href: `https://twitter.com/intent/tweet?text=${encodeURIComponent(`${event?.title || "NexaAfriqa event"} ${eventUrl}`)}` },
  ];

  const handleTicketAction = () => {
    if (!event || !isLoaded) return;
    const destination = event.productId ? `/events/${event.slug}/checkout${window.location.search}` : buildEventPurchaseUrl({ title: event.title, slug: event.slug });
    router.push(isSignedIn ? destination : signInHref(destination));
  };

  async function submitApplication(submitEvent) {
    submitEvent.preventDefault();
    if (!isLoaded || !isSignedIn) return;
    if (validatingVideo) {
      setVideoError("Please wait while the video is checked.");
      return;
    }
    if (!videoFile) {
      setVideoError("Upload a performance video before submitting.");
      return;
    }
    setSubmittingApplication(true);
    setApplicationMessage("");
    setVideoError("");
    try {
      const uploadData = new FormData();
      uploadData.append("video", videoFile.file);
      uploadData.append("duration", String(videoFile.duration));
      const uploadResponse = await fetch("/api/auditions/video", { method: "POST", body: uploadData });
      const uploadPayload = await uploadResponse.json().catch(() => ({}));
      if (!uploadResponse.ok) throw new Error(uploadPayload.error || "Unable to upload performance video.");

      const response = await fetch("/api/auditions/applications", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...applicationForm, videoUrl: uploadPayload.fileId }) });
      const payload = await response.json().catch(() => ({}));
      setApplicationMessage(response.ok ? "Application submitted. Track your status in My auditions." : payload.error || "Unable to submit application.");
      if (response.ok) {
        setApplicationForm((current) => ({ ...current, slotId: "", applicantName: "", applicantEmail: "", phone: "", performanceType: "", experienceLevel: "", bio: "", videoUrl: "" }));
        setVideoFile(null);
      }
    } catch (error) {
      setVideoError(error.message || "Unable to upload performance video.");
    } finally {
      setSubmittingApplication(false);
    }
  }

  function handleVideoChange(changeEvent) {
    const file = changeEvent.target.files?.[0];
    setVideoError("");
    setVideoFile(null);
    setValidatingVideo(false);
    if (!file) return;
    const extension = file.name.slice(file.name.lastIndexOf(".")).toLowerCase();
    const allowedTypes = ["video/mp4", "video/webm", "video/quicktime"];
    const allowedExtensions = [".mp4", ".webm", ".mov"];
    if (!allowedTypes.includes(file.type) && !(file.type === "" && allowedExtensions.includes(extension))) {
      setVideoError("Use an MP4, WebM, or MOV video.");
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setVideoError("The performance video must be 15 MB or smaller.");
      return;
    }
    setVideoFile({ file, duration: null });
    setValidatingVideo(true);
    const preview = document.createElement("video");
    const objectUrl = URL.createObjectURL(file);
    let settled = false;
    const cleanup = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      setValidatingVideo(false);
      preview.remove();
      URL.revokeObjectURL(objectUrl);
    };
    const checkDuration = () => {
      if (!Number.isFinite(preview.duration) || preview.duration <= 0) return;
      const duration = preview.duration;
      cleanup();
      if (duration > 30) {
        setVideoFile(null);
        setVideoError("The performance video must be 30 seconds or shorter.");
        return;
      }
      setVideoFile({ file, duration });
    };
    const timeout = window.setTimeout(() => {
      cleanup();
      setVideoError("The video duration could not be read. Choose another video.");
    }, 10000);
    preview.preload = "metadata";
    preview.onloadedmetadata = checkDuration;
    preview.ondurationchange = checkDuration;
    preview.onloadeddata = checkDuration;
    preview.oncanplay = checkDuration;
    preview.onerror = async () => {
      if (extension === ".mp4") {
        try {
          const duration = await readMp4Duration(file);
          cleanup();
          if (duration > 30) {
            setVideoFile(null);
            setVideoError("The performance video must be 30 seconds or shorter.");
            return;
          }
          setVideoFile({ file, duration });
          return;
        } catch {}
      }
      cleanup();
      setVideoFile(null);
      setVideoError("The video duration could not be read. Choose another video.");
    };
    preview.muted = true;
    preview.style.display = "none";
    document.body.appendChild(preview);
    preview.src = objectUrl;
    preview.load();
  }

  const performers = Array.isArray(event?.performers) ? event.performers : [];
  const schedule = event?.sessions || [];
  const auditionSlots = event?.audition?.slots || [];
  const youtubeEmbedUrl = getYouTubeEmbedUrl(event?.promoVideoUrl);
  const youtubeThumbnail = getYouTubeThumbnailUrl(event?.promoVideoUrl);
  const heroImage = event?.heroImage || event?.product?.images?.[0] || youtubeThumbnail;

  if (loading) {
    return <div className="mx-auto max-w-5xl px-4 py-16 text-sm text-slate-500">Loading event…</div>;
  }

  if (!event) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 text-center">
        <p className="text-xl font-semibold text-slate-800">Event not found</p>
        <Link href="/events" className="mt-4 inline-block text-sm font-medium text-violet-600">Back to events</Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 text-slate-700">
      <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
        <div className="relative h-64 overflow-hidden bg-gradient-to-br from-violet-500 via-indigo-500 to-slate-900 bg-cover bg-center md:h-[22rem]" style={heroImage && (!event.promoVideoUrl || (youtubeEmbedUrl && !playPromo)) ? { backgroundImage: `linear-gradient(to top, rgba(15,23,42,.45), rgba(15,23,42,.08)), url(${heroImage})` } : undefined}>
          {youtubeEmbedUrl && playPromo ? <iframe src={`${youtubeEmbedUrl}?autoplay=1`} title={`${event.title} promotional video`} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" className="absolute inset-0 h-full w-full border-0" /> : youtubeEmbedUrl ? <button type="button" onClick={() => setPlayPromo(true)} aria-label={`Play ${event.title} promotional video`} className="absolute inset-0 flex h-full w-full items-center justify-center bg-slate-950/10 transition hover:bg-slate-950/20"><span className="flex h-16 w-16 items-center justify-center rounded-full bg-red-600 text-white shadow-xl ring-4 ring-white/30"><Play className="ml-1 h-7 w-7 fill-current" /></span></button> : event.promoVideoUrl ? <video src={event.promoVideoUrl} poster={heroImage} controls playsInline preload="none" className="absolute inset-0 h-full w-full object-cover" /> : null}
          {!event.promoVideoUrl && <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(255,255,255,0.2),_transparent_55%)]" />}
          <div className="absolute left-5 right-5 top-5 flex items-center justify-between gap-4 md:left-8 md:right-8">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/10 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-white backdrop-blur-sm">
              <Sparkles className="h-3.5 w-3.5" /> Featured event
            </span>
            <button onClick={() => changePreference(saved ? "unsave" : "save", { eventId: event.id, reminderAt: saved ? null : new Date(new Date(event.startsAt).getTime() - 24 * 60 * 60 * 1000) }, setSaved)} className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-2 text-xs font-medium text-white backdrop-blur-sm ring-1 ring-white/20 hover:bg-white/15">
              <Heart className={`h-3.5 w-3.5 ${saved ? "fill-current" : ""}`} /> {saved ? "Saved" : "Save"}
            </button>
          </div>
        </div>

        <div className="p-5 md:p-8">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
            <div className="space-y-4">
              <div>
                <h1 className="text-3xl font-bold text-slate-900 md:text-5xl">{event.title}</h1>
                <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-slate-500">
                  <span className="inline-flex items-center gap-1"><CalendarDays className="h-4 w-4" /> {format(new Date(event.startsAt), "dd MMM yyyy")}</span>
                  <span className="inline-flex items-center gap-1"><Clock3 className="h-4 w-4" /> {format(new Date(event.startsAt), "hh:mm a")}</span>
                  <span className="inline-flex items-center gap-1"><MapPin className="h-4 w-4" /> {event.venue || "Venue to be confirmed"}</span>
                </div>
              </div>
            </div>

            <div className="min-w-[260px] rounded-2xl border border-slate-200 bg-slate-50 p-4 shadow-sm lg:max-w-xs">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">Tickets from</p>
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-1 text-[10px] font-semibold text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Secure checkout
                </span>
              </div>
              <p className="mt-2 text-3xl font-bold text-slate-900">KES {Number(cheapestTier?.price || 0).toLocaleString()}</p>
              <p className="mt-1 text-sm text-slate-500">{cheapestTier?.name || "General Admission"}</p>
              <button onClick={handleTicketAction} className="mt-4 w-full rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white hover:bg-slate-800">
                Buy tickets
              </button>
            </div>
          </div>

          <div className="mt-8 grid gap-6 lg:grid-cols-[1.7fr_0.9fr]">
            <div className="space-y-6">
              <section className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
                <h2 className="text-lg font-semibold text-slate-800">About this event</h2>
                <p className="mt-3 whitespace-pre-line leading-7 text-slate-600">{event.description || "The organizer has not added an event description yet."}</p>
              </section>

              {(event.ticketTiers || []).length > 0 && (
                <section className="rounded-2xl border border-slate-200 bg-white p-5">
                  <h2 className="text-lg font-semibold text-slate-800">Ticket tiers</h2>
                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    {(event.ticketTiers || []).map((tier, index) => {
                      const soldOut = tier.capacity != null && Number(tier.capacity) - Number(tier.soldCount || 0) <= 0;
                      const accent = ["bg-[#f4c95d]", "bg-[#f28d70]", "bg-[#83c9bc]"][index % 3];
                      const benefits = Array.isArray(tier.benefits) ? tier.benefits.filter(Boolean).slice(0, 2) : [];
                      const benefitText = benefits.length ? benefits.join(" - ") : "Access to the event and secure QR entry";
                      const BenefitIcon = benefitIcon(benefitText);
                      return <div key={tier.id} className={`relative overflow-hidden rounded-[1.25rem] border-2 p-5 ${soldOut ? "border-rose-200 opacity-60" : "border-slate-200 shadow-sm"}`}>
                        <span className={`absolute right-0 top-0 h-24 w-24 translate-x-8 -translate-y-8 rounded-full ${accent}`} />
                        {index === 1 && <span className="absolute left-4 top-4 z-10 flex items-center gap-1 rounded-full bg-slate-950 px-2.5 py-1 text-[9px] font-black uppercase tracking-widest text-white"><BadgeCheck className="h-3 w-3 text-[#f4c95d]" />Popular</span>}
                        <div className={index === 1 ? "pt-7" : ""}><p className="text-[10px] font-bold uppercase tracking-[0.22em] text-slate-500">{tier.description || "General admission"}</p><div className="mt-2 flex items-start justify-between gap-3"><h3 className="text-2xl font-black tracking-tight text-slate-950">{tier.name}</h3><span className={`flex min-w-20 flex-col items-center rounded-xl px-3 py-2 ${accent} text-slate-950`}><span className="text-[10px] font-bold uppercase tracking-widest">KES</span><span className="text-2xl font-black leading-none">{Number(tier.price).toLocaleString()}</span></span></div></div>
                        <p className="mt-5 flex min-h-10 items-start gap-2 text-sm leading-5 text-slate-700"><BenefitIcon className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />{benefitText}</p>
                        <div className="mt-4 flex flex-wrap justify-between gap-2 border-t border-slate-950/10 pt-3 text-[11px] font-bold uppercase tracking-wider text-slate-600"><span>{tier.saleEndsAt ? `Ends ${format(new Date(tier.saleEndsAt), "dd MMM")}` : "On sale now"}</span><span>{soldOut ? "Sold out" : "Available"}</span></div>
                      </div>;
                    })}
                  </div>
                </section>
              )}

              {schedule.length > 0 && <section className="rounded-2xl border border-slate-200 bg-white p-5">
                <h2 className="text-lg font-semibold text-slate-800">Schedule</h2>
                <div className="mt-4 space-y-3">
                  {schedule.map((slot) => (
                    <div key={slot.id} className="flex gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <div className="w-24 shrink-0 text-sm font-semibold text-violet-700">{format(new Date(slot.startsAt), "h:mm a")}</div>
                      <div className="text-sm text-slate-600">{slot.title}</div>
                    </div>
                  ))}
                </div>
              </section>}

              {auditionSlots.length > 0 && <section className="rounded-2xl border border-slate-200 bg-white p-5">
                <h2 className="text-lg font-semibold text-slate-800">Audition times</h2>
                <div className="mt-4 space-y-3">
                  {auditionSlots.map((slot) => {
                    const remaining = Math.max(Number(slot.capacity) - Number(slot.bookedCount || 0), 0);
                    return <div key={slot.id} className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="font-semibold text-slate-800">{format(new Date(slot.startsAt), "EEEE, dd MMM yyyy")}</p>
                        <p className="text-sm text-slate-600">{format(new Date(slot.startsAt), "h:mm a")} - {format(new Date(slot.endsAt), "h:mm a")}</p>
                        {slot.venue && <p className="mt-1 text-xs text-slate-500">{slot.venue}</p>}
                      </div>
                      <p className={`text-xs font-semibold ${remaining > 0 ? "text-emerald-700" : "text-rose-600"}`}>
                        {remaining > 0 ? `${remaining} place${remaining === 1 ? "" : "s"} available` : "Fully booked"}
                      </p>
                    </div>;
                  })}
                </div>
              </section>}

              {event.audition && auditionSlots.length > 0 && <section id="audition-application" className="scroll-mt-24 rounded-2xl border border-violet-200 bg-violet-50/50 p-5">
                <h2 className="text-lg font-semibold text-slate-800">Apply to audition</h2>
                <Link href="/auditions" className="mt-2 inline-block text-sm font-semibold text-violet-700 underline">Already applied? Track your status in My auditions</Link>
                <p className="mt-2 text-sm text-slate-600">Choose an available time and tell the organizer about your performance.</p>
                {!isLoaded ? <p className="mt-4">Loading...</p> : !isSignedIn ? <button type="button" className="ui-button ui-button-primary mt-4" onClick={() => router.push(signInHref(`${window.location.pathname}${window.location.search}#audition-application`))}>Sign in to apply</button> : <form onSubmit={submitApplication} className="mt-4 grid gap-3 sm:grid-cols-2">
                  <select required className="ui-input sm:col-span-2" value={applicationForm.slotId} onChange={(submitEvent) => setApplicationForm({ ...applicationForm, slotId: submitEvent.target.value })}><option value="">Choose an audition time</option>{auditionSlots.filter((slot) => Number(slot.bookedCount) < Number(slot.capacity)).map((slot) => <option key={slot.id} value={slot.id}>{format(new Date(slot.startsAt), "dd MMM yyyy, h:mm a")} - {format(new Date(slot.endsAt), "h:mm a")}</option>)}</select>
                  <input required className="ui-input" placeholder="Full name" value={applicationForm.applicantName} onChange={(submitEvent) => setApplicationForm({ ...applicationForm, applicantName: submitEvent.target.value })} />
                  <input required type="email" className="ui-input" placeholder="Email address" value={applicationForm.applicantEmail} onChange={(submitEvent) => setApplicationForm({ ...applicationForm, applicantEmail: submitEvent.target.value })} />
                  <input className="ui-input" placeholder="Phone number" value={applicationForm.phone} onChange={(submitEvent) => setApplicationForm({ ...applicationForm, phone: submitEvent.target.value })} />
                  <input className="ui-input" placeholder="Performance type" value={applicationForm.performanceType} onChange={(submitEvent) => setApplicationForm({ ...applicationForm, performanceType: submitEvent.target.value })} />
                  <input className="ui-input" placeholder="Experience level" value={applicationForm.experienceLevel} onChange={(submitEvent) => setApplicationForm({ ...applicationForm, experienceLevel: submitEvent.target.value })} />
                  <label className="ui-label sm:col-span-2">Performance video <input required type="file" accept="video/mp4,video/webm,video/quicktime" className="ui-input" onChange={handleVideoChange} /> <span className="mt-1 block text-xs font-normal text-slate-500">MP4, WebM, or MOV. Maximum 30 seconds and 15 MB.</span></label>
                  <textarea required rows="4" className="ui-input sm:col-span-2" placeholder="Tell us about your act" value={applicationForm.bio} onChange={(submitEvent) => setApplicationForm({ ...applicationForm, bio: submitEvent.target.value })} />
                  <button disabled={submittingApplication || validatingVideo} className="ui-button ui-button-primary sm:col-span-2">{submittingApplication ? "Submitting..." : validatingVideo ? "Checking video..." : "Submit audition application"}</button>
                </form>}
                {videoError && <p role="alert" className="mt-3 text-sm font-semibold text-rose-700">{videoError}</p>}
                {applicationMessage && <p className="mt-3 text-sm font-semibold text-slate-700">{applicationMessage}</p>}
              </section>}

              {performers.length > 0 && (
                <section className="rounded-2xl border border-slate-200 bg-white p-5">
                  <h2 className="text-lg font-semibold text-slate-800">Featured performers</h2>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {performers.map((performer) => (
                      <span key={performer} className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm text-slate-600">{performer}</span>
                    ))}
                  </div>
                </section>
              )}

              <section className="rounded-2xl border border-slate-200 bg-white p-5">
                <h2 className="text-lg font-semibold text-slate-800">Visitor details</h2>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3"><div className="flex items-center gap-2 text-sm font-semibold text-slate-800"><UserRoundCheck className="h-4 w-4 text-violet-600" /> Age restriction</div><p className="mt-2 text-sm text-slate-600">{event.ageRestriction || "No restriction specified by the organizer."}</p></div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3"><div className="flex items-center gap-2 text-sm font-semibold text-slate-800"><Accessibility className="h-4 w-4 text-violet-600" /> Accessibility</div><p className="mt-2 text-sm text-slate-600">{event.accessibility || "Contact the organizer for accessibility arrangements."}</p></div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3"><div className="flex items-center gap-2 text-sm font-semibold text-slate-800"><Ear className="h-4 w-4 text-violet-600" /> Venue rules</div><p className="mt-2 text-sm text-slate-600">{event.venueRules || "No venue rules have been added."}</p></div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3"><div className="flex items-center gap-2 text-sm font-semibold text-slate-800"><BadgeCheck className="h-4 w-4 text-violet-600" /> Ticket guarantee</div><p className="mt-2 text-sm text-slate-600">All paid tickets include digital confirmation, QR access, and secure payment verification.</p></div>
                </div>
              </section>
            </div>

            <aside className="space-y-5">
              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <div className="flex items-center gap-2 text-slate-800 font-semibold"><Ticket className="h-4 w-4" /> Event details</div>
                <ul className="mt-4 space-y-3 text-sm text-slate-600">
                  <li className="flex items-start gap-2"><MapPin className="mt-0.5 h-4 w-4 text-slate-400" /> {event.venue || "Venue TBD"}</li>
                  <li className="flex items-start gap-2"><CalendarDays className="mt-0.5 h-4 w-4 text-slate-400" /> {format(new Date(event.startsAt), "EEEE, dd MMM yyyy")}</li>
                  <li className="flex items-start gap-2"><Clock3 className="mt-0.5 h-4 w-4 text-slate-400" /> {format(new Date(event.startsAt), "hh:mm a")}</li>
                  <li className="flex items-start gap-2"><Users className="mt-0.5 h-4 w-4 text-slate-400" /> {event._count?.tickets || 0} tickets sold so far</li>
                </ul>

                <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(event.venue || event.title)}`} target="_blank" rel="noreferrer" className="mt-4 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-700">
                  <Map className="h-4 w-4 text-violet-600" /> Open map
                </a>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <h3 className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-400">Organizer</h3>
                <div className="mt-4 flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div>
                    <p className="font-semibold text-slate-800">{event.organizerName || event.store?.name || "NexaAfriqa Events"}</p>
                    <p className="text-sm text-slate-500">{event.organizerVerified || event.store?.status === "approved" ? "Verified organizer" : "Organizer"}</p>
                  </div>
                  {(event.organizerVerified || event.store?.status === "approved") && <div className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700"><ShieldCheck className="h-4 w-4" /> Verified</div>}
                </div>
                <div className="mt-4 space-y-2 text-sm text-slate-600">
                  <p>Previous events: {event.store?._count?.events || "34+"}</p>
                  <p>Organizer since: {event.store?.createdAt ? format(new Date(event.store.createdAt), "yyyy") : "Verified history"}</p>
                </div>
                {event.store?.id && <button onClick={() => changePreference(following ? "unfollow" : "follow", { storeId: event.store.id }, setFollowing)} className="mt-4 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold">{following ? "Following organizer" : "Follow organizer"}</button>}
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <div className="flex items-center gap-2 text-slate-800 font-semibold"><Share2 className="h-4 w-4" /> Share</div>
                {eventQr && (
                  <div className="mt-4 flex flex-col items-center gap-2">
                    <img src={eventQr} alt="Event QR code" className="h-44 w-44 rounded-xl border border-slate-200 bg-white p-2" />
                    <button type="button" onClick={downloadEventQr} className="inline-flex items-center gap-2 rounded-full border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:border-slate-300 hover:text-slate-800"><Download className="h-4 w-4" />Download QR</button>
                  </div>
                )}
                <div className="mt-4 flex flex-wrap gap-2">
                  {shareLinks.map((share) => (
                    <a key={share.label} href={share.href} target="_blank" rel="noreferrer" className="rounded-full border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:border-slate-300 hover:text-slate-800">
                      {share.label}
                    </a>
                  ))}
                  <button type="button" onClick={shareEvent} className="rounded-full border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:border-slate-300 hover:text-slate-800">Share</button>
                  <button type="button" onClick={copyEventLink} className="rounded-full border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:border-slate-300 hover:text-slate-800">Copy link</button>
                </div>
                {shareStatus && <p className="mt-2 text-xs text-slate-500">{shareStatus}</p>}
              </div>

              <div className="rounded-2xl border border-slate-200 bg-violet-50 p-4 text-sm text-violet-800">
                <div className="flex items-center gap-2 font-semibold"><ShieldCheck className="h-4 w-4" /> Secure purchase</div>
                <p className="mt-2">M-Pesa and Pesapal checkout. Transparent fees and refund policy are shown before you pay.</p>
                <a href={`mailto:${event.supportEmail || "support@nexafriqa.com"}`} className="mt-3 inline-block font-semibold underline">Customer support</a>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <h3 className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-400">Policies</h3>
                <div className="mt-4 space-y-3 text-sm text-slate-600">
                  <div className="flex items-start gap-2"><CircleDollarSign className="mt-0.5 h-4 w-4 text-violet-600" /> {event.refundPolicy || "Refund eligibility has not been specified. Contact support before purchasing."}</div>
                  {event.cancellationPolicy && <div className="flex items-start gap-2"><CalendarDays className="mt-0.5 h-4 w-4 text-violet-600" /> {event.cancellationPolicy}</div>}
                  <div className="flex items-start gap-2"><CalendarPlus className="mt-0.5 h-4 w-4 text-violet-600" /> Add to calendar and save this event reminder.</div>
                  <div className="flex items-start gap-2"><Download className="mt-0.5 h-4 w-4 text-violet-600" /> Digital tickets are downloadable and available in your account.</div>
                </div>
              </div>
            </aside>
          </div>
        </div>
      </div>

      {reviews.length > 0 && <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-5"><h2 className="text-xl font-bold text-slate-900">Attendee reviews</h2><div className="mt-4 grid gap-4 md:grid-cols-2">{reviews.slice(0, 4).map((review) => <article key={review.id} className="rounded-xl bg-slate-50 p-4"><div className="flex justify-between"><strong>{review.user?.name || "Attendee"}</strong><span className="text-amber-600">{"★".repeat(review.rating)}</span></div>{review.verified && <p className="mt-1 text-xs font-bold uppercase tracking-wider text-emerald-700">Verified attendee</p>}<p className="mt-3 text-sm text-slate-600">{review.body}</p></article>)}</div></section>}
      {relatedEvents.length > 0 && <section className="mt-8"><h2 className="text-xl font-bold text-slate-900">Related events</h2><div className="mt-4 grid gap-4 md:grid-cols-3">{relatedEvents.map((item) => <Link key={item.id} href={`/events/${item.slug}`} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><p className="font-bold text-slate-900">{item.title}</p><p className="mt-2 text-sm text-slate-500">{item.venue || "Venue TBC"} · {format(new Date(item.startsAt), "dd MMM")}</p></Link>)}</div></section>}

      <div className="sticky bottom-0 z-20 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur md:hidden">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Tickets from</p>
            <p className="text-lg font-bold text-slate-900">KES {Number(cheapestTier?.price || 0).toLocaleString()}</p>
          </div>
          <button onClick={handleTicketAction} className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white">
            Buy tickets <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
