"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Mail,
  MapPin,
  MessageCircle,
  UserRound,
  UsersRound,
  WalletCards,
} from "lucide-react";
import { buildWhatsAppLink, sanitizeWhatsAppNumber } from "@/lib/whatsapp-link";

const STATUS_STYLES = {
  CONFIRMED: "bg-emerald-100 text-emerald-800",
  PENDING: "bg-amber-100 text-amber-800",
  EXPIRED: "bg-slate-200 text-slate-700",
  CANCELLED: "bg-rose-100 text-rose-800",
};

function formatDate(value) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(value));
}

function StayBookingCard({ booking, onCancel, cancelling }) {
  const property = booking.unit.accommodation.product;
  const phone = booking.status === "CONFIRMED"
    ? sanitizeWhatsAppNumber(booking.whatsappContact)
    : "";
  const contactName = booking.isHost ? booking.guest.name : "the host";
  const message = booking.isHost
    ? `Hi ${contactName}, I am contacting you about your booking at ${property.name} from ${booking.checkIn.slice(0, 10)} to ${booking.checkOut.slice(0, 10)}.`
    : `Hi ${contactName}, I am contacting you about my stay at ${property.name} from ${booking.checkIn.slice(0, 10)} to ${booking.checkOut.slice(0, 10)}.`;
  const whatsappLink = phone
    ? buildWhatsAppLink(phone, message)
    : null;

  return (
    <article className="overflow-hidden rounded-3xl border border-slate-200 bg-white p-5 shadow-[0_8px_28px_rgba(15,23,42,0.06)] sm:p-6">
      <div className="flex items-start gap-4">
        <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl bg-slate-100 sm:h-24 sm:w-24">
          {property.images?.[0] ? (
            <Image
              src={property.images[0]}
              alt={property.name}
              fill
              sizes="96px"
              className="object-cover"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-xs text-slate-400">
              No photo
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold leading-snug text-slate-950 sm:text-xl">
                {property.name}
              </h2>
              <p className="mt-1 text-sm font-semibold text-slate-600">
                {booking.isHost ? "Host reservation" : "Guest booking"}
              </p>
            </div>
            <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold tracking-wide ${STATUS_STYLES[booking.status] || "bg-slate-100 text-slate-700"}`}>
              {booking.status}
            </span>
          </div>

          {property.location && (
            <p className="mt-2 flex items-center gap-1.5 text-sm text-slate-500">
              <MapPin size={15} aria-hidden="true" />
              {property.location}
            </p>
          )}

          <div className="mt-4 grid gap-3 text-sm text-slate-700 sm:grid-cols-[1fr_auto] sm:items-center">
            <div className="space-y-2">
              <p className="flex items-center gap-2">
                <CalendarDays size={17} className="shrink-0 text-slate-500" aria-hidden="true" />
                <span>{formatDate(booking.checkIn)} – {formatDate(booking.checkOut)}</span>
              </p>
              <p className="flex flex-wrap items-center gap-2">
                <UsersRound size={17} className="shrink-0 text-slate-500" aria-hidden="true" />
                <span>{booking.guests} {booking.guests === 1 ? "guest" : "guests"}</span>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <WalletCards size={17} className="shrink-0 text-slate-500" aria-hidden="true" />
                <span>KES {Number(booking.totalPriceSnapshot).toLocaleString("en-KE")}</span>
              </p>
            </div>
          </div>
        </div>
      </div>

      {booking.isHost && (
        <div className="mt-5 space-y-2 border-t border-slate-100 pt-4 text-sm text-slate-700">
          <p className="flex items-center gap-2">
            <UserRound size={17} className="shrink-0 text-slate-500" aria-hidden="true" />
            <span>{booking.guest.name}</span>
          </p>
          <p className="flex items-center gap-2 break-all">
            <Mail size={17} className="shrink-0 text-slate-500" aria-hidden="true" />
            <span>{booking.guest.email}</span>
          </p>
        </div>
      )}

      {booking.status === "PENDING" && (
        <p className="mt-4 flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
          <Clock3 size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>
            Waiting for payment verification. This page refreshes automatically every 30 seconds.
            {booking.holdExpiresAt && ` Hold expires ${new Date(booking.holdExpiresAt).toLocaleString()}.`}
          </span>
        </p>
      )}

      {booking.paymentReviewRequired && (
        <p className="mt-4 flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
          <AlertTriangle size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>Payment needs review. Do not pay again; contact support for assistance.</span>
        </p>
      )}

      {booking.status === "CONFIRMED" && (
        <p className="mt-4 flex items-start gap-2 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">
          <CheckCircle2 size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>
            {booking.isHost ? "This guest’s stay is confirmed." : "Payment successful — your booking is confirmed."}
            {" "}Eligible refunds are reviewed and processed manually by an administrator.
          </span>
        </p>
      )}

      {booking.status === "EXPIRED" && !booking.paymentReviewRequired && (
        <p className="mt-4 flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
          <AlertTriangle size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>Payment was not verified before the hold expired. If you paid, contact support before retrying.</span>
        </p>
      )}

      {booking.refundRecord && (
        <p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
          Refund: {booking.refundRecord.status} · KES {Number(booking.refundRecord.amount).toLocaleString("en-KE")}
          {booking.refundRecord.processedAt
            ? ` · processed ${new Date(booking.refundRecord.processedAt).toLocaleDateString()}`
            : " · manual processing pending"}
        </p>
      )}

      {(whatsappLink || ["PENDING", "CONFIRMED"].includes(booking.status)) && (
        <div className="mt-5 grid gap-2">
          {whatsappLink && (
            <a
              href={whatsappLink}
              target="_blank"
              rel="noreferrer"
              className="flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-[#20ad59] px-5 py-3 text-base font-bold text-white transition hover:bg-[#178b47] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2"
            >
              <MessageCircle size={18} aria-hidden="true" />
              Chat with {booking.isHost ? "Guest" : "Host"}
            </a>
          )}
          {["PENDING", "CONFIRMED"].includes(booking.status) && (
            <button
              type="button"
              onClick={() => onCancel(booking.id)}
              disabled={cancelling}
              className="min-h-14 w-full rounded-full border-2 border-blue-800 bg-white px-5 py-3 text-base font-bold text-blue-900 transition hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {cancelling ? "Cancelling…" : "Cancel Booking"}
            </button>
          )}
        </div>
      )}
    </article>
  );
}

export default function StayBookingsPage() {
  const [bookings, setBookings] = useState([]);
  const [error, setError] = useState("");
  const [cancellingId, setCancellingId] = useState("");

  const load = useCallback(async () => {
    const response = await fetch("/api/stays/bookings", { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) setError(data.error || "Sign in to see bookings");
    else {
      setBookings(data.bookings);
      setError("");
    }
  }, []);

  useEffect(() => {
    load().catch(() => setError("Could not load bookings"));
  }, [load]);

  useEffect(() => {
    if (!bookings.some((booking) => booking.status === "PENDING")) return undefined;
    const interval = setInterval(() => {
      load().catch(() => setError("Could not refresh bookings"));
    }, 30_000);
    return () => clearInterval(interval);
  }, [bookings, load]);

  async function cancel(id) {
    setCancellingId(id);
    setError("");
    try {
      const response = await fetch(`/api/stays/bookings/${id}`, { method: "POST" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not cancel booking");
      await load();
    } catch (cancelError) {
      setError(cancelError.message || "Could not cancel booking");
    } finally {
      setCancellingId("");
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 sm:py-12">
      <div className="mx-auto max-w-4xl">
        <Link
          href="/rentals?tab=stays"
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 transition hover:text-slate-950"
        >
          <ArrowLeft size={18} aria-hidden="true" />
          Stays
        </Link>

        <header className="mb-8 mt-7 sm:mb-10">
          <p className="text-sm font-bold uppercase tracking-[0.16em] text-emerald-700">
            Your stays
          </p>
          <h1 className="mt-2 max-w-3xl font-serif text-4xl font-bold leading-tight tracking-tight text-slate-950 sm:text-5xl">
            My bookings &amp; host reservations
          </h1>
          <p className="mt-3 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
            Your guest bookings and reservations for properties you host.
          </p>
        </header>

        {error && (
          <p role="alert" className="mb-5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            {error}
          </p>
        )}

        <div className="space-y-5">
          {bookings.map((booking) => (
            <StayBookingCard
              key={booking.id}
              booking={booking}
              onCancel={cancel}
              cancelling={cancellingId === booking.id}
            />
          ))}

          {!bookings.length && !error && (
            <div className="rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
              <CalendarDays size={32} className="mx-auto text-slate-400" aria-hidden="true" />
              <h2 className="mt-4 text-lg font-bold text-slate-900">No bookings yet</h2>
              <p className="mt-1 text-sm text-slate-600">
                Your guest bookings and host reservations will appear here.
              </p>
              <Link
                href="/rentals?tab=stays"
                className="mt-5 inline-flex rounded-full bg-blue-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-blue-700"
              >
                Browse stays
              </Link>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
