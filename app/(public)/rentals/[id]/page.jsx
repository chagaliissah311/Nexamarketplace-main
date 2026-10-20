'use client'
import { useState, useEffect } from "react"
import { useParams } from "next/navigation"
import { CheckCircle2Icon, CalendarIcon, PhoneIcon, ArrowRightIcon, Loader2Icon, MapPinIcon, BedIcon, BathIcon, StarIcon } from "lucide-react"
import Link from "next/link"
import Loading from "@/components/Loading"
import Image from "next/image"
import RatingModal from "@/components/RatingModal"
import clientLogger from '@/lib/clientLogger'
import RentalAvailabilityWatchButton from "@/components/RentalAvailabilityWatchButton";

export default function RentalBookingPage() {
  const params = useParams()
  const rentalId = params?.id
  const [rental, setRental] = useState(null)
  const [bookingStatus, setBookingStatus] = useState("idle")
  const [phoneNumber, setPhoneNumber] = useState("")
  const [error, setError] = useState("")
  const [selectedImage, setSelectedImage] = useState(0)
  const [ratingModal, setRatingModal] = useState(null)
  const [lastOrderId, setLastOrderId] = useState(null)
  const [preferredDate, setPreferredDate] = useState("")
  const [notes, setNotes] = useState("")
  const [requiresApproval, setRequiresApproval] = useState(false)
  const paymentMethod = "PAYHERO"
  const viewingUnavailable = rental?.availabilityPaused || rental?.isAvailable === false || rental?.availableUnits === 0

  useEffect(() => {
    if (!rentalId) return
    const load = async () => {
      try {
        const res = await fetch(`/api/product/retrieve?id=${encodeURIComponent(rentalId)}`)
        const data = await res.json()
        if (!res.ok) {
          throw new Error(data.error || `Failed to fetch rental (${res.status})`)
        }
        setRental(data.product || null)
      } catch (err) {
        clientLogger.error("Failed to load rental:", err)
      }
    }
    load()
  }, [rentalId])

  const handleBookViewing = async (e) => {
    e.preventDefault()
    setBookingStatus("loading")
    setError("")

  try {
  const res = await fetch("/api/store/rentals/book", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ rentalId, phone: phoneNumber, paymentMethod, preferredDate: preferredDate || undefined, notes: notes || undefined }),
  })
      const data = await res.json()
  if (res.ok) {
  setLastOrderId(data.order?.id || null)
  setRequiresApproval(!!data.requiresApproval)
  setBookingStatus("success")
  } else {
        setError(data.error || "Booking failed")
        setBookingStatus("error")
      }
    } catch (err) {
      setError("Network error")
      setBookingStatus("error")
    }
  }

  if (!rental) return <Loading />

  if (bookingStatus === "success") {
    return (
      <div className="max-w-md mx-auto my-12 p-8 border border-slate-100 rounded-2xl shadow-xl bg-white text-center animate-in fade-in-50 duration-300">
        <div className="flex justify-center mb-4">
          <CheckCircle2Icon className="w-16 h-16 text-green-500 bg-green-50 p-2 rounded-full" />
        </div>
        <h2 className="text-2xl font-bold text-slate-800 mb-2">Viewing Request Sent!</h2>
        <p className="text-sm text-slate-500 mb-6">
          {requiresApproval
            ? "Your request has been submitted. The landlord will review and approve it before payment can proceed."
            : "Your payment window is open. Complete payment to lock in your slot."
          }
        </p>

        <div className="bg-slate-50 rounded-xl p-4 text-left space-y-3 mb-6 border border-slate-100 text-sm">
          <div className="flex items-center gap-3 text-slate-600">
            <CalendarIcon size={16} className="text-slate-400" />
            <span>Viewing for: <strong className="text-slate-800">{rental?.name || "Property"}</strong></span>
          </div>
          <div className="flex items-center gap-3 text-slate-600">
            <PhoneIcon size={16} className="text-slate-400" />
            <span>Payment phone: <strong className="text-slate-800">{phoneNumber}</strong></span>
          </div>
        </div>

        <div className="space-y-3">
          <Link
            href="/orders"
            className="flex items-center justify-center gap-2 w-full bg-slate-900 text-white font-medium py-3 px-4 rounded-xl hover:bg-slate-800 transition"
          >
            Track in My Orders <ArrowRightIcon size={16} />
          </Link>
          <button
            onClick={() => {
              setBookingStatus("idle")
              setRatingModal(null)
            }}
            className="text-xs text-slate-400 hover:text-slate-600 transition underline"
          >
            Back to Rental Details
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-50 py-10 px-4">
      <div className="max-w-5xl mx-auto">
        <Link href="/rentals" className="text-xs text-slate-400 hover:text-slate-600 underline mb-4 inline-block">
          ← Back to listings
        </Link>

        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          {/* Image Gallery */}
          <div className="relative h-48 sm:h-64 bg-slate-100">
            {rental.images && rental.images.length > 0 ? (
              <>
                <Image
                  src={rental.images[selectedImage]}
                  alt={rental.name}
                  fill
                  className="object-contain"
                />
                {rental.images.length > 1 && (
                  <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex gap-2">
                    {rental.images.map((img, idx) => (
                      <button
                        key={idx}
                        onClick={() => setSelectedImage(idx)}
                        className={`w-2.5 h-2.5 rounded-full transition ${selectedImage === idx ? "bg-white" : "bg-white/50"}`}
                      />
                    ))}
                  </div>
                )}
              </>
            ) : (
              <div className="w-full h-full flex items-center justify-center text-slate-400">
                No image available
              </div>
            )}
          </div>

          <div className="p-6 sm:p-8">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-6">
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold text-slate-800">{rental.name}</h1>
                <p className="text-sm text-slate-500 mt-1 flex items-center gap-1">
                  <MapPinIcon size={14} /> {rental.location || "Eldoret / Location Pending"}
                </p>
                {Number.isInteger(rental.availableUnits) && Number.isInteger(rental.totalUnits) && (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {rental.availableUnits === 0 ? (
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700">Fully booked</span>
                    ) : rental.availableUnits < rental.totalUnits ? (
                      <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-800">Only {rental.availableUnits} left</span>
                    ) : (
                      <span className="rounded-full bg-green-50 px-2.5 py-1 text-xs font-bold text-green-800">Available</span>
                    )}
                    {(rental.availabilityPaused || rental.isAvailable === false) && <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600">Paused</span>}
                    {rental.availabilityUnconfirmed && <span className="rounded-full bg-orange-50 px-2.5 py-1 text-xs font-bold text-orange-800">Availability unconfirmed</span>}
                  </div>
                )}
              </div>
              <div className="text-left sm:text-right">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  {rental.viewingFee ? "Viewing / Booking Fee" : "Monthly Price"}
                </p>
                <p className="text-2xl font-black text-slate-800">
                  Ksh {rental.viewingFee || rental.price || 0}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-4 mb-6">
              {rental.bedrooms ? (
                <span className="flex items-center gap-1.5 text-sm text-slate-600 bg-slate-50 px-3 py-1.5 rounded-lg">
                  <BedIcon size={16} className="text-slate-400" /> {rental.bedrooms} Bedroom{rental.bedrooms > 1 ? "s" : ""}
                </span>
              ) : null}
              {rental.bathrooms ? (
                <span className="flex items-center gap-1.5 text-sm text-slate-600 bg-slate-50 px-3 py-1.5 rounded-lg">
                  <BathIcon size={16} className="text-slate-400" /> {rental.bathrooms} Bathroom{rental.bathrooms > 1 ? "s" : ""}
                </span>
              ) : null}
            </div>

            <div className="mb-8">
              <h3 className="text-sm font-bold text-slate-700 uppercase tracking-wider mb-2">Description</h3>
              <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-line">
                {rental.description && !/Theatrical Production Script/i.test(rental.description)
                  ? rental.description
                  : "A well-maintained rental unit available in a secure, accessible neighborhood."}
              </p>
            </div>

            {rental.rating && rental.rating.length > 0 && (
              <div className="mb-8">
                <h3 className="text-sm font-bold text-slate-700 uppercase tracking-wider mb-2">Ratings & Reviews</h3>
                <div className="flex items-center gap-2 mb-3">
                  <div className="flex items-center gap-1">
                    <StarIcon className="text-yellow-500 fill-current" size={18} />
                    <span className="text-lg font-bold text-slate-800">
                      {(rental.rating.reduce((sum, r) => sum + (r.rating || 0), 0) / rental.rating.length).toFixed(1)}
                    </span>
                  </div>
                  <span className="text-xs text-slate-400">({rental.rating.length} review{rental.rating.length !== 1 ? "s" : ""})</span>
                </div>
                <div className="space-y-2 max-h-40 overflow-y-auto">
                  {rental.rating.slice(0, 5).map((reviewItem, idx) => (
                    <div key={idx} className="bg-slate-50 rounded-lg p-3 border border-slate-100">
                      <div className="flex items-center gap-1 mb-1">
                        {Array.from({ length: 5 }, (_, i) => (
                          <StarIcon
                            key={i}
                            className={`size-3.5 ${i < (reviewItem.rating || 0) ? "text-yellow-500 fill-current" : "text-gray-300"}`}
                          />
                        ))}
                      </div>
                      {reviewItem.review && (
                        <p className="text-xs text-slate-600 leading-relaxed">{reviewItem.review}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {rental.availability && rental.availability.length > 0 && (
              <div className="mb-6 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider">Availability</h3>
                    <p className="text-xs text-slate-500">Busy dates are vendor blocked. Open days can be selected before you request a viewing.</p>
                  </div>
                  <span className="text-xs text-slate-500">Next 14 days</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                  {rental.availability.slice(0, 14).map((day) => (
                    <button
                      key={day.date}
                      type="button"
                      disabled={!day.isAvailable}
                      onClick={() => setPreferredDate(day.date)}
                      className={`rounded-xl border px-3 py-2 text-left text-xs transition ${day.isAvailable ? "border-green-200 bg-green-50 text-green-700 hover:bg-green-100" : day.isBusy ? "border-amber-200 bg-amber-50 text-amber-700" : "border-slate-200 bg-slate-100 text-slate-500"}`}
                    >
                      <div className="font-semibold">{day.label}</div>
                      <div className="mt-1 text-[10px] uppercase tracking-wide">
                        {day.status === "AVAILABLE" ? "Open" : day.status === "BUSY" ? "Busy" : "Booked"}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="border-t border-slate-100 pt-6">
              <button
                onClick={() => setRatingModal({ productId: rental.id })}
                className="mb-4 flex items-center gap-2 text-sm font-bold text-slate-700 hover:text-slate-900 transition"
              >
                <StarIcon size={16} className="text-yellow-500" />
                Rate this property
              </button>

              <h3 className="text-lg font-bold text-slate-800 mb-4">Book a Viewing</h3>
              {viewingUnavailable && <p className="mb-4 text-sm font-semibold text-slate-700">{rental.availabilityPaused || rental.isAvailable === false ? "This listing is paused." : "This listing is fully booked."} New viewing requests are unavailable.</p>}
              {viewingUnavailable && <div className="mb-4"><RentalAvailabilityWatchButton rentalId={rental.id} /></div>}
              <p className="text-sm text-slate-500 mb-4">
                Pay the viewing fee of <strong className="text-slate-800">Ksh {rental.viewingFee || 200}</strong> to schedule your visit.
              </p>

<form onSubmit={handleBookViewing} className="space-y-4 max-w-md">
  <div>
    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">
      PayHero contact phone <span className="text-red-500">*</span>
    </label>
    <input
      type="tel"
      value={phoneNumber}
      onChange={(e) => setPhoneNumber(e.target.value)}
      placeholder="2547..."
      required
      className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm outline-none focus:border-slate-400"
    />
  </div>

  <div>
    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">
      Preferred Viewing Date <span className="text-slate-400">(optional)</span>
    </label>
    <input
      type="date"
      value={preferredDate}
      onChange={(e) => setPreferredDate(e.target.value)}
      min={new Date().toISOString().split("T")[0]}
      className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm outline-none focus:border-slate-400"
    />
  </div>

  <div>
    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">
      Notes for Landlord <span className="text-slate-400">(optional)</span>
    </label>
    <textarea
      value={notes}
      onChange={(e) => setNotes(e.target.value)}
      rows={3}
      placeholder="Preferred time, specific questions, etc."
      className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm outline-none focus:border-slate-400 resize-none"
    />
  </div>

  {error && <p className="text-red-600 text-xs">{error}</p>}

  {bookingStatus === "success" && !requiresApproval && (
    <div className="bg-green-50 border border-green-200 text-green-700 rounded-xl p-3 text-xs">
      Booking request submitted. Complete payment through PayHero when the landlord approves the viewing.
    </div>
  )}

  {bookingStatus === "success" && requiresApproval && (
    <div className="bg-blue-50 border border-blue-200 text-blue-700 rounded-xl p-3 text-xs">
      Booking request submitted! Awaiting landlord confirmation. You&apos;ll be notified when it&apos;s ready for payment.
    </div>
  )}

                <p className="text-sm font-semibold text-slate-700">Payment method: PayHero</p>
                <button
                  type="submit"
                  data-testid="request-viewing"
                  disabled={bookingStatus === "loading" || viewingUnavailable}
                  className="w-full bg-green-600 text-white text-sm font-bold py-3 rounded-xl hover:bg-green-700 disabled:opacity-50 transition flex items-center justify-center gap-2"
                >
                  {bookingStatus === "loading" ? (
                    <>
                      <Loader2Icon className="animate-spin" size={16} />
                      Processing...
                    </>
                  ) : (
                    viewingUnavailable ? "Viewing unavailable" : "Pay Viewing Fee"
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setRatingModal({ productId: rental.id, orderId: lastOrderId })}
                  className="mt-3 flex items-center justify-center gap-2 w-full bg-white border border-slate-200 text-slate-700 text-sm font-bold py-2.5 rounded-xl hover:bg-slate-50 transition"
                >
                  <StarIcon size={16} className="text-yellow-500" />
                  Rate this property
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
