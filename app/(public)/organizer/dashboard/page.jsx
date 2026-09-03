"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BarChart3,
  CalendarDays,
  Gift,
  Megaphone,
  Plus,
  QrCode,
  Share2,
  Ticket,
  TrendingUp,
  Upload,
  Users,
  X,
} from "lucide-react";
import { buildCampaignTrackingUrl } from "@/lib/eventDiscovery";
import { uploadToImageKit } from "@/lib/imageKitClientUpload";
import { validateUploadFile } from "@/lib/mediaUploadValidation";

const EMPTY_WORKSPACE = {
  store: null,
  events: [],
  coupons: [],
  analytics: {
    salesByDay: [],
    salesByHour: [],
    customerLocations: [],
    funnel: [],
  },
  summary: {
    views: 0,
    ticketsSold: 0,
    revenue: 0,
    conversion: 0,
    checkIns: 0,
    noShows: 0,
    refunds: 0,
    failedPayments: 0,
    returningAttendees: 0,
  },
};
const EVENT_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
];
const EVENT_IMAGE_MAX_BYTES = 10 * 1024 * 1024;

function HeroImageUpload({ value, onChange, uploading, onUpload }) {
  return (
    <div className="md:col-span-1">
      <span className="ui-label">Hero image</span>
      {value && (
        <div className="relative mt-2 overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
          <Image
            src={value}
            alt="Event hero preview"
            width={900}
            height={500}
            className="h-40 w-full object-cover"
          />
          <button
            type="button"
            onClick={() => onChange("")}
            disabled={uploading}
            aria-label="Remove hero image"
            className="absolute right-2 top-2 rounded-full bg-slate-950/75 p-1.5 text-white hover:bg-slate-950 disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      <label
        className={`mt-2 flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-violet-300 bg-white px-4 py-3 text-sm font-semibold text-violet-700 hover:bg-violet-50 ${uploading ? "pointer-events-none opacity-60" : ""}`}
      >
        <Upload className="h-4 w-4" />
        {uploading
          ? "Uploading to ImageKit…"
          : value
            ? "Replace image"
            : "Upload image"}
        <input
          type="file"
          accept={EVENT_IMAGE_TYPES.join(",")}
          className="sr-only"
          disabled={uploading}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) onUpload(file);
          }}
        />
      </label>
      <p className="mt-1 text-xs text-slate-500">
        JPG, PNG, WebP, GIF or AVIF · maximum 10 MB
      </p>
    </div>
  );
}

export default function OrganizerDashboardPage() {
  const router = useRouter();
  const [data, setData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [campaign, setCampaign] = useState({
    eventId: "",
    name: "",
    source: "whatsapp",
    medium: "social",
    campaign: "",
    scheduledAt: "",
  });
  const [promo, setPromo] = useState({
    eventId: "",
    code: "",
    discount: 10,
    expiresAt: "",
  });
  const [eventForm, setEventForm] = useState({
    eventId: "",
    description: "",
    venue: "",
    heroImage: "",
    promoVideoUrl: "",
    performers: "",
    ageRestriction: "",
    accessibility: "",
    venueRules: "",
    refundPolicy: "",
    supportEmail: "",
  });
  const [tierForm, setTierForm] = useState({
    eventId: "",
    name: "Regular",
    description: "",
    benefits: "",
    price: "",
    capacity: "",
    saleEndsAt: "",
  });
  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState({
    title: "",
    description: "",
    category: "LIVE_ENTERTAINMENT",
    venue: "",
    startsAt: "",
    endsAt: "",
    heroImage: "",
    promoVideoUrl: "",
    supportEmail: "",
    performers: "",
    tierName: "Regular",
    tierDescription: "General admission",
    tierBenefits: "",
    price: "",
    capacity: "",
    saleEndsAt: "",
    publishNow: true,
  });
  const [imageUploadTarget, setImageUploadTarget] = useState("");
  const [message, setMessage] = useState("");
  const load = useCallback(async () => {
    setIsLoading(true);
    setError("");
    try {
      const response = await fetch("/api/organizer/events", {
        cache: "no-store",
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload.error || `Request failed (${response.status})`);
      }
      const value = await response.json();
      const workspace =
        value && Object.keys(value).length ? value : EMPTY_WORKSPACE;
      setData(workspace);
      if (workspace.events?.[0]) {
        const first = workspace.events[0];
        setCampaign((current) => ({
          ...current,
          eventId: current.eventId || first.id,
        }));
        setPromo((current) => ({
          ...current,
          eventId: current.eventId || first.id,
        }));
        setTierForm((current) => ({
          ...current,
          eventId: current.eventId || first.id,
        }));
        setEventForm((current) =>
          current.eventId
            ? current
            : {
                eventId: first.id,
                description: first.description || "",
                venue: first.venue || "",
                heroImage: first.heroImage || "",
                promoVideoUrl: first.promoVideoUrl || "",
                performers: Array.isArray(first.performers)
                  ? first.performers.join(", ")
                  : "",
                ageRestriction: first.ageRestriction || "",
                accessibility: first.accessibility || "",
                venueRules: first.venueRules || "",
                refundPolicy: first.refundPolicy || "",
                supportEmail: first.supportEmail || "",
              },
        );
      }
    } catch (fetchError) {
      setData(EMPTY_WORKSPACE);
      setError(
        fetchError.message === "Unauthorized"
          ? "Please sign in to access your organizer workspace."
          : "We couldn’t load your organizer workspace. Please try again.",
      );
    } finally {
      setIsLoading(false);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  async function createCampaign(event) {
    event.preventDefault();
    setMessage("");
    const response = await fetch("/api/organizer/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(campaign),
    });
    const payload = await response.json();
    setMessage(response.ok ? "Campaign link created." : payload.error);
    if (response.ok) load();
  }
  async function createPromo(event) {
    event.preventDefault();
    const response = await fetch("/api/organizer/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...promo, kind: "promo" }),
    });
    const payload = await response.json();
    setMessage(response.ok ? "Promo code created." : payload.error);
    if (response.ok) load();
  }
  async function submit(kind, payload) {
    const response = await fetch("/api/organizer/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...payload, kind }),
    });
    const result = await response.json();
    setMessage(
      response.ok
        ? `${kind === "tier" ? "Ticket tier" : "Event"} saved.`
        : result.error,
    );
    if (response.ok) load();
  }
  async function uploadHeroImage(file, target) {
    setMessage("");
    const validation = validateUploadFile(file, {
      allowedTypes: EVENT_IMAGE_TYPES,
      maxSizeBytes: EVENT_IMAGE_MAX_BYTES,
      fieldName: "hero image",
    });
    if (!validation.ok) return setMessage(validation.error);
    setImageUploadTarget(target);
    try {
      const uploaded = await uploadToImageKit(file, "/events/hero-images");
      if (target === "create")
        setCreateForm((current) => ({ ...current, heroImage: uploaded.url }));
      else setEventForm((current) => ({ ...current, heroImage: uploaded.url }));
      setMessage("Hero image uploaded to ImageKit.");
    } catch (uploadError) {
      setMessage(uploadError.message || "Hero image upload failed.");
    } finally {
      setImageUploadTarget("");
    }
  }
  async function createEvent(event) {
    event.preventDefault();
    setMessage("");
    const response = await fetch("/api/organizer/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...createForm,
        kind: "create-event",
        performers: createForm.performers
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean),
        tierBenefits: createForm.tierBenefits
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean),
      }),
    });
    const result = await response.json();
    if (!response.ok)
      return setMessage(result.error || "Event could not be created.");
    setMessage(`“${createForm.title}” was created successfully.`);
    setShowCreate(false);
    setCreateForm((current) => ({
      ...current,
      title: "",
      description: "",
      venue: "",
      startsAt: "",
      endsAt: "",
      heroImage: "",
      promoVideoUrl: "",
      performers: "",
      price: "",
      capacity: "",
      saleEndsAt: "",
    }));
    await load();
  }
  function selectEvent(eventId) {
    const selected = data.events.find((event) => event.id === eventId);
    if (!selected) return;
    setEventForm({
      eventId,
      description: selected.description || "",
      venue: selected.venue || "",
      heroImage: selected.heroImage || "",
      promoVideoUrl: selected.promoVideoUrl || "",
      performers: Array.isArray(selected.performers)
        ? selected.performers.join(", ")
        : "",
      ageRestriction: selected.ageRestriction || "",
      accessibility: selected.accessibility || "",
      venueRules: selected.venueRules || "",
      refundPolicy: selected.refundPolicy || "",
      supportEmail: selected.supportEmail || "",
    });
  }
  if (isLoading && !data)
    return (
      <div className="mx-auto max-w-7xl px-4 py-16 text-slate-500">
        Loading organizer workspace…
      </div>
    );
  if (error) {
    const isUnauthorized =
      error.includes("sign in") || error.includes("Unauthorized");
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center">
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-left shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-rose-600">
            Organizer workspace
          </p>
          <h1 className="mt-3 text-2xl font-bold text-slate-900">
            Unable to load dashboard
          </h1>
          <p className="mt-3 text-slate-600">{error}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            {isUnauthorized ? (
              <button
                onClick={() =>
                  router.push("/sign-in?redirect_url=/organizer/dashboard")
                }
                className="ui-button ui-button-primary"
              >
                Sign in
              </button>
            ) : (
              <button onClick={load} className="ui-button ui-button-primary">
                Retry
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }
  const summary = data.summary;
  const cards = [
    ["Tickets sold", summary.ticketsSold, Ticket],
    ["Revenue", `KES ${Number(summary.revenue).toLocaleString()}`, BarChart3],
    ["Conversion", `${summary.conversion}%`, TrendingUp],
    ["Check-ins", summary.checkIns, Users],
  ];
  return (
    <main className="mx-auto max-w-7xl px-4 py-10 text-slate-700">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-600">
            Organizer workspace
          </p>
          <h1 className="mt-2 text-3xl font-bold text-slate-900">
            {data.store?.name || "Organizer"} dashboard
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Create the event first, add ticket options, promote it, then manage
            entry and sales.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setShowCreate((value) => !value)}
            className="ui-button ui-button-primary"
          >
            <Plus className="h-4 w-4" />
            Create event
          </button>
          <Link
            href="/organizer/check-in"
            className="ui-button ui-button-secondary"
          >
            <QrCode className="h-4 w-4" />
            Check-in desk
          </Link>
          <Link href="/events" className="ui-button ui-button-secondary">
            Public events
          </Link>
        </div>
      </div>
      <nav className="mt-6 flex gap-2 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-2 text-sm font-semibold">
        <a
          href="#events"
          className="whitespace-nowrap rounded-xl px-3 py-2 hover:bg-slate-50"
        >
          1. Events
        </a>
        <a
          href="#tickets"
          className="whitespace-nowrap rounded-xl px-3 py-2 hover:bg-slate-50"
        >
          2. Tickets
        </a>
        <a
          href="#marketing"
          className="whitespace-nowrap rounded-xl px-3 py-2 hover:bg-slate-50"
        >
          3. Marketing
        </a>
        <a
          href="#analytics"
          className="whitespace-nowrap rounded-xl px-3 py-2 hover:bg-slate-50"
        >
          4. Analytics
        </a>
        <Link
          href="/organizer/check-in"
          className="whitespace-nowrap rounded-xl px-3 py-2 hover:bg-slate-50"
        >
          5. Check-in
        </Link>
      </nav>
      {!data.store && (
        <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-5">
          <h2 className="font-bold text-amber-900">
            Set up your organizer profile first
          </h2>
          <p className="mt-2 text-sm text-amber-800">
            Events need an organizer store for payments, branding, and
            ownership.
          </p>
          <Link
            href="/create-store"
            className="ui-button ui-button-primary mt-4"
          >
            Create organizer profile
          </Link>
        </div>
      )}
      {showCreate && (
        <section
          id="events"
          className="mt-6 rounded-3xl border-2 border-violet-200 bg-violet-50/40 p-5 md:p-7"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-violet-600">
                New event
              </p>
              <h2 className="mt-2 text-2xl font-bold text-slate-900">
                Create an event and its first ticket
              </h2>
              <p className="mt-2 text-sm text-slate-600">
                Required fields are marked *. You can add more ticket tiers and
                marketing after creation.
              </p>
            </div>
            <button
              onClick={() => setShowCreate(false)}
              className="text-sm font-semibold text-slate-500"
            >
              Close
            </button>
          </div>
          <form
            onSubmit={createEvent}
            className="mt-6 grid gap-4 md:grid-cols-2"
          >
            <label className="ui-label">
              Event title *
              <input
                required
                className="ui-input"
                value={createForm.title}
                onChange={(e) =>
                  setCreateForm({ ...createForm, title: e.target.value })
                }
                placeholder="Nairobi Jazz Night"
              />
            </label>
            <label className="ui-label">
              Category *
              <select
                className="ui-input"
                value={createForm.category}
                onChange={(e) =>
                  setCreateForm({ ...createForm, category: e.target.value })
                }
              >
                {[
                  ["LIVE_ENTERTAINMENT", "Live entertainment"],
                  ["MUSIC", "Music"],
                  ["DRAMA_AND_THEATER", "Drama & theatre"],
                  ["COMEDY", "Comedy"],
                  ["DANCE", "Dance"],
                  ["ART_AND_CULTURE", "Art & culture"],
                  ["COACHING_AND_MASTERCLASSES", "Coaching & masterclasses"],
                ].map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="ui-label md:col-span-2">
              Description *
              <textarea
                required
                rows="4"
                className="ui-input"
                value={createForm.description}
                onChange={(e) =>
                  setCreateForm({ ...createForm, description: e.target.value })
                }
                placeholder="Tell attendees what they will experience."
              />
            </label>
            <label className="ui-label">
              Venue *
              <input
                required
                className="ui-input"
                value={createForm.venue}
                onChange={(e) =>
                  setCreateForm({ ...createForm, venue: e.target.value })
                }
                placeholder="Venue, town or online"
              />
            </label>
            <label className="ui-label">
              Support email
              <input
                type="email"
                className="ui-input"
                value={createForm.supportEmail}
                onChange={(e) =>
                  setCreateForm({ ...createForm, supportEmail: e.target.value })
                }
              />
            </label>
            <label className="ui-label">
              Starts *
              <input
                required
                type="datetime-local"
                className="ui-input"
                value={createForm.startsAt}
                onChange={(e) =>
                  setCreateForm({ ...createForm, startsAt: e.target.value })
                }
              />
            </label>
            <label className="ui-label">
              Ends
              <input
                type="datetime-local"
                className="ui-input"
                value={createForm.endsAt}
                onChange={(e) =>
                  setCreateForm({ ...createForm, endsAt: e.target.value })
                }
              />
            </label>
            <HeroImageUpload
              value={createForm.heroImage}
              onChange={(heroImage) =>
                setCreateForm((current) => ({ ...current, heroImage }))
              }
              uploading={imageUploadTarget === "create"}
              onUpload={(file) => uploadHeroImage(file, "create")}
            />
            <label className="ui-label">
              Promo video URL
              <input
                className="ui-input"
                value={createForm.promoVideoUrl}
                onChange={(e) =>
                  setCreateForm({
                    ...createForm,
                    promoVideoUrl: e.target.value,
                  })
                }
                placeholder="https://…"
              />
            </label>
            <label className="ui-label md:col-span-2">
              Performers or speakers
              <input
                className="ui-input"
                value={createForm.performers}
                onChange={(e) =>
                  setCreateForm({ ...createForm, performers: e.target.value })
                }
                placeholder="Artist One, Speaker Two"
              />
            </label>
            <div className="md:col-span-2 border-t border-violet-200 pt-4">
              <h3 className="font-bold text-slate-900">First ticket option</h3>
            </div>
            <label className="ui-label">
              Ticket type *
              <select
                className="ui-input"
                value={createForm.tierName}
                onChange={(e) =>
                  setCreateForm({ ...createForm, tierName: e.target.value })
                }
              >
                {[
                  "Early Bird",
                  "Regular",
                  "VIP",
                  "Group or Couple",
                  "Student",
                  "Complimentary",
                ].map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
            </label>
            <label className="ui-label">
              Ticket benefits
              <input
                className="ui-input"
                value={createForm.tierBenefits}
                onChange={(e) =>
                  setCreateForm({ ...createForm, tierBenefits: e.target.value })
                }
                placeholder="Entry, reserved seating"
              />
            </label>
            <label className="ui-label">
              Price in KES *
              <input
                required
                type="number"
                min="0"
                className="ui-input"
                value={createForm.price}
                onChange={(e) =>
                  setCreateForm({ ...createForm, price: e.target.value })
                }
              />
            </label>
            <label className="ui-label">
              Available quantity *
              <input
                required
                type="number"
                min="1"
                className="ui-input"
                value={createForm.capacity}
                onChange={(e) =>
                  setCreateForm({ ...createForm, capacity: e.target.value })
                }
              />
            </label>
            <label className="ui-label">
              Ticket sales end
              <input
                type="datetime-local"
                className="ui-input"
                value={createForm.saleEndsAt}
                onChange={(e) =>
                  setCreateForm({ ...createForm, saleEndsAt: e.target.value })
                }
              />
            </label>
            <label className="flex items-center gap-3 self-end rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold">
              <input
                type="checkbox"
                checked={createForm.publishNow}
                onChange={(e) =>
                  setCreateForm({ ...createForm, publishNow: e.target.checked })
                }
              />
              Publish immediately
            </label>
            <button
              disabled={!data.store || Boolean(imageUploadTarget)}
              className="ui-button ui-button-primary md:col-span-2"
            >
              <CalendarDays className="h-4 w-4" />
              {imageUploadTarget === "create"
                ? "Uploading image…"
                : "Create event"}
            </button>
          </form>
        </section>
      )}
      {!showCreate && data.events.length === 0 && data.store && (
        <button
          onClick={() => setShowCreate(true)}
          className="mt-6 w-full rounded-3xl border-2 border-dashed border-violet-300 bg-violet-50 p-10 text-center"
        >
          <Plus className="mx-auto h-8 w-8 text-violet-600" />
          <span className="mt-3 block text-xl font-bold text-slate-900">
            Create your first event
          </span>
          <span className="mt-2 block text-sm text-slate-600">
            Add event details and your first ticket option in one guided form.
          </span>
        </button>
      )}
      <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {cards.map(([label, value, Icon]) => (
          <div
            key={label}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <div className="flex justify-between">
              <p className="text-xs uppercase tracking-widest text-slate-400">
                {label}
              </p>
              <Icon className="h-4 w-4 text-violet-600" />
            </div>
            <p className="mt-4 text-3xl font-bold text-slate-900">{value}</p>
          </div>
        ))}
      </div>
      <div className="mt-6 grid gap-4 sm:grid-cols-5">
        {[
          ["Event views", summary.views],
          ["Failed payments", summary.failedPayments],
          ["Refunds", summary.refunds],
          ["No-shows", summary.noShows],
          ["Returning attendees", summary.returningAttendees],
        ].map(([label, value]) => (
          <div className="rounded-xl bg-slate-50 p-4" key={label}>
            <p className="text-xs text-slate-500">{label}</p>
            <p className="mt-1 text-xl font-bold text-slate-900">{value}</p>
          </div>
        ))}
      </div>
      <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-bold text-slate-900">Event content manager</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit("event", {
              ...eventForm,
              performers: eventForm.performers
                .split(",")
                .map((item) => item.trim())
                .filter(Boolean),
            });
          }}
          className="mt-4 grid gap-3 md:grid-cols-2"
        >
          <select
            className="ui-input md:col-span-2"
            value={eventForm.eventId}
            onChange={(e) => selectEvent(e.target.value)}
          >
            {data.events.map((event) => (
              <option key={event.id} value={event.id}>
                {event.title}
              </option>
            ))}
          </select>
          <textarea
            className="ui-input md:col-span-2"
            rows="4"
            placeholder="Full event description"
            value={eventForm.description}
            onChange={(e) =>
              setEventForm({ ...eventForm, description: e.target.value })
            }
          />
          <input
            className="ui-input"
            placeholder="Venue"
            value={eventForm.venue}
            onChange={(e) =>
              setEventForm({ ...eventForm, venue: e.target.value })
            }
          />
          <input
            className="ui-input"
            placeholder="Support email"
            value={eventForm.supportEmail}
            onChange={(e) =>
              setEventForm({ ...eventForm, supportEmail: e.target.value })
            }
          />
          <HeroImageUpload
            value={eventForm.heroImage}
            onChange={(heroImage) =>
              setEventForm((current) => ({ ...current, heroImage }))
            }
            uploading={imageUploadTarget === "edit"}
            onUpload={(file) => uploadHeroImage(file, "edit")}
          />
          <input
            className="ui-input"
            placeholder="Promotional video URL"
            value={eventForm.promoVideoUrl}
            onChange={(e) =>
              setEventForm({ ...eventForm, promoVideoUrl: e.target.value })
            }
          />
          <input
            className="ui-input md:col-span-2"
            placeholder="Performers or speakers, comma separated"
            value={eventForm.performers}
            onChange={(e) =>
              setEventForm({ ...eventForm, performers: e.target.value })
            }
          />
          <input
            className="ui-input"
            placeholder="Age restriction"
            value={eventForm.ageRestriction}
            onChange={(e) =>
              setEventForm({ ...eventForm, ageRestriction: e.target.value })
            }
          />
          <input
            className="ui-input"
            placeholder="Accessibility details"
            value={eventForm.accessibility}
            onChange={(e) =>
              setEventForm({ ...eventForm, accessibility: e.target.value })
            }
          />
          <textarea
            className="ui-input"
            placeholder="Venue rules"
            value={eventForm.venueRules}
            onChange={(e) =>
              setEventForm({ ...eventForm, venueRules: e.target.value })
            }
          />
          <textarea
            className="ui-input"
            placeholder="Refund policy"
            value={eventForm.refundPolicy}
            onChange={(e) =>
              setEventForm({ ...eventForm, refundPolicy: e.target.value })
            }
          />
          <button
            disabled={Boolean(imageUploadTarget)}
            className="ui-button ui-button-primary md:col-span-2"
          >
            {imageUploadTarget === "edit"
              ? "Uploading image…"
              : "Save event content"}
          </button>
        </form>
      </section>
      <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-bold text-slate-900">Ticket tier manager</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit("tier", {
              ...tierForm,
              benefits: tierForm.benefits
                .split(",")
                .map((item) => item.trim())
                .filter(Boolean),
            });
          }}
          className="mt-4 grid gap-3 md:grid-cols-4"
        >
          <select
            className="ui-input"
            value={tierForm.eventId}
            onChange={(e) =>
              setTierForm({ ...tierForm, eventId: e.target.value })
            }
          >
            {data.events.map((event) => (
              <option key={event.id} value={event.id}>
                {event.title}
              </option>
            ))}
          </select>
          <select
            className="ui-input"
            value={tierForm.name}
            onChange={(e) => setTierForm({ ...tierForm, name: e.target.value })}
          >
            {[
              "Early Bird",
              "Regular",
              "VIP",
              "Group or Couple",
              "Student",
              "Complimentary",
            ].map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
          <input
            required
            type="number"
            min="0"
            className="ui-input"
            placeholder="Price"
            value={tierForm.price}
            onChange={(e) =>
              setTierForm({ ...tierForm, price: e.target.value })
            }
          />
          <input
            type="number"
            min="0"
            className="ui-input"
            placeholder="Capacity"
            value={tierForm.capacity}
            onChange={(e) =>
              setTierForm({ ...tierForm, capacity: e.target.value })
            }
          />
          <input
            className="ui-input md:col-span-2"
            placeholder="Description"
            value={tierForm.description}
            onChange={(e) =>
              setTierForm({ ...tierForm, description: e.target.value })
            }
          />
          <input
            className="ui-input"
            placeholder="Benefits, comma separated"
            value={tierForm.benefits}
            onChange={(e) =>
              setTierForm({ ...tierForm, benefits: e.target.value })
            }
          />
          <input
            type="datetime-local"
            className="ui-input"
            value={tierForm.saleEndsAt}
            onChange={(e) =>
              setTierForm({ ...tierForm, saleEndsAt: e.target.value })
            }
          />
          <button className="ui-button ui-button-primary md:col-span-4">
            Add ticket tier
          </button>
        </form>
      </section>
      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-bold text-slate-900">
            <Megaphone className="mr-2 inline h-5 w-5 text-violet-600" />
            Create tracked campaign
          </h2>
          <form
            onSubmit={createCampaign}
            className="mt-4 grid gap-3 sm:grid-cols-2"
          >
            <select
              className="ui-input sm:col-span-2"
              value={campaign.eventId}
              onChange={(e) =>
                setCampaign({ ...campaign, eventId: e.target.value })
              }
            >
              {data.events.map((event) => (
                <option key={event.id} value={event.id}>
                  {event.title}
                </option>
              ))}
            </select>
            <input
              required
              className="ui-input"
              placeholder="Campaign name"
              value={campaign.name}
              onChange={(e) =>
                setCampaign({ ...campaign, name: e.target.value })
              }
            />
            <input
              required
              className="ui-input"
              placeholder="Campaign slug"
              value={campaign.campaign}
              onChange={(e) =>
                setCampaign({ ...campaign, campaign: e.target.value })
              }
            />
            <select
              className="ui-input"
              value={campaign.source}
              onChange={(e) =>
                setCampaign({ ...campaign, source: e.target.value })
              }
            >
              <option value="whatsapp">WhatsApp</option>
              <option value="email">Email</option>
              <option value="facebook">Facebook</option>
              <option value="affiliate">Affiliate</option>
            </select>
            <input
              className="ui-input"
              value={campaign.medium}
              onChange={(e) =>
                setCampaign({ ...campaign, medium: e.target.value })
              }
            />
            <button className="ui-button ui-button-primary sm:col-span-2">
              Create link
            </button>
          </form>
          {message && <p className="mt-3 text-sm font-semibold">{message}</p>}
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-bold text-slate-900">
            <Share2 className="mr-2 inline h-5 w-5 text-violet-600" />
            Campaign performance
          </h2>
          <div className="mt-4 space-y-3">
            {data.events
              .flatMap((event) =>
                event.campaigns.map((item) => ({ ...item, event })),
              )
              .map((item) => {
                const link = buildCampaignTrackingUrl(
                  `/events/${item.event.slug}`,
                  item.source,
                  item.medium,
                  item.campaign,
                );
                return (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-200 p-3"
                  >
                    <div className="flex justify-between">
                      <strong>{item.name}</strong>
                      <span className="text-xs">
                        {item.clicks} clicks · {item.conversions} sales
                      </span>
                    </div>
                    <a
                      href={link}
                      className="mt-2 block break-all text-xs text-violet-700"
                    >
                      {link}
                    </a>
                    {item.source === "whatsapp" && (
                      <a
                        target="_blank"
                        rel="noreferrer"
                        className="mt-2 inline-block text-xs font-bold text-emerald-700"
                        href={`https://wa.me/?text=${encodeURIComponent(`${item.event.title}: ${link}`)}`}
                      >
                        Share on WhatsApp
                      </a>
                    )}
                  </div>
                );
              })}
            {!data.events.some((event) => event.campaigns.length) && (
              <p className="text-sm text-slate-500">
                Create a campaign to start tracking clicks and sales.
              </p>
            )}
          </div>
        </section>
      </div>
      <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-bold text-slate-900">
          <Gift className="mr-2 inline h-5 w-5 text-violet-600" />
          Sales by event and tier
        </h2>
        <div className="mt-4 overflow-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b">
                <th className="p-3">Event</th>
                <th className="p-3">Tier</th>
                <th className="p-3">Sold</th>
                <th className="p-3">Capacity</th>
                <th className="p-3">Revenue potential</th>
              </tr>
            </thead>
            <tbody>
              {data.events.flatMap((event) =>
                event.ticketTiers.map((tier) => (
                  <tr className="border-b" key={tier.id}>
                    <td className="p-3">{event.title}</td>
                    <td className="p-3">{tier.name}</td>
                    <td className="p-3">{tier.soldCount}</td>
                    <td className="p-3">{tier.capacity ?? "Unlimited"}</td>
                    <td className="p-3">
                      KES{" "}
                      {(Number(tier.price) * tier.soldCount).toLocaleString()}
                    </td>
                  </tr>
                )),
              )}
            </tbody>
          </table>
        </div>
      </section>
      <section className="mt-8 grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-bold text-slate-900">Views-to-purchase funnel</h2>
          <div className="mt-4 space-y-3">
            {data.analytics.funnel.map((item) => (
              <div key={item.name}>
                <div className="flex justify-between text-sm">
                  <span>{item.name}</span>
                  <strong>{item.value}</strong>
                </div>
                <div className="mt-1 h-2 rounded-full bg-slate-100">
                  <div
                    className="h-2 rounded-full bg-violet-600"
                    style={{
                      width: `${Math.max(2, data.analytics.funnel[0]?.value ? (item.value / data.analytics.funnel[0].value) * 100 : 0)}%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-bold text-slate-900">
            Sales timing and audience
          </h2>
          <div className="mt-4 grid grid-cols-3 gap-4">
            <div>
              <p className="text-xs uppercase text-slate-400">By day</p>
              {data.analytics.salesByDay.slice(-7).map((item) => (
                <p className="mt-2 text-sm" key={item.name}>
                  {item.name}: <strong>{item.value}</strong>
                </p>
              ))}
            </div>
            <div>
              <p className="text-xs uppercase text-slate-400">By hour</p>
              {data.analytics.salesByHour.map((item) => (
                <p className="mt-2 text-sm" key={item.name}>
                  {item.name}: <strong>{item.value}</strong>
                </p>
              ))}
            </div>
            <div>
              <p className="text-xs uppercase text-slate-400">Locations</p>
              {data.analytics.customerLocations.map((item) => (
                <p className="mt-2 text-sm" key={item.name}>
                  {item.name}: <strong>{item.value}</strong>
                </p>
              ))}
              {!data.analytics.customerLocations.length && (
                <p className="mt-2 text-sm text-slate-500">
                  No location data yet
                </p>
              )}
            </div>
          </div>
        </div>
      </section>
      <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-bold text-slate-900">
          <Gift className="mr-2 inline h-5 w-5 text-violet-600" />
          Promo codes
        </h2>
        <form onSubmit={createPromo} className="mt-4 grid gap-3 md:grid-cols-5">
          <select
            className="ui-input"
            value={promo.eventId}
            onChange={(e) => setPromo({ ...promo, eventId: e.target.value })}
          >
            {data.events.map((event) => (
              <option key={event.id} value={event.id}>
                {event.title}
              </option>
            ))}
          </select>
          <input
            required
            className="ui-input"
            placeholder="CODE"
            value={promo.code}
            onChange={(e) =>
              setPromo({ ...promo, code: e.target.value.toUpperCase() })
            }
          />
          <input
            required
            type="number"
            min="1"
            max="100"
            className="ui-input"
            value={promo.discount}
            onChange={(e) => setPromo({ ...promo, discount: e.target.value })}
          />
          <input
            required
            type="datetime-local"
            className="ui-input"
            value={promo.expiresAt}
            onChange={(e) => setPromo({ ...promo, expiresAt: e.target.value })}
          />
          <button className="ui-button ui-button-primary">Create promo</button>
        </form>
        <div className="mt-4 flex flex-wrap gap-2">
          {data.coupons.map((coupon) => (
            <span
              key={coupon.code}
              className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700"
            >
              {coupon.code} · {Number(coupon.discount)}% off
            </span>
          ))}
        </div>
      </section>
    </main>
  );
}
