'use client'
import { useState } from "react"
import clientLogger from '@/lib/clientLogger'
import { useRouter } from "next/navigation"
import Image from "next/image"
import Link from "next/link"
import { Plus, X, Upload } from "lucide-react"
import { toast } from "react-hot-toast"
import { uploadToImageKit } from "@/lib/imageKitClientUpload"
import { useAuth } from "@clerk/nextjs" // 🔐 IMPORTED: Clerk Client Hooks Module

export default function NewRentalPage() {
  const router = useRouter()
  const { getToken } = useAuth() // ⚡ EXTRAPOLATED: Live Session Token Generator Engine
  const [loading, setLoading] = useState(false)
  const [listingType, setListingType] = useState(null)
  const [images, setImages] = useState([])
  const [formData, setFormData] = useState({
    name: "",
    description: "",
    location: "",
    price: "",
    totalUnits: "1",
    bedrooms: "",
    bathrooms: "",
    viewingFee: "",
    isAvailable: true,
  })

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target
    setFormData((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }))
  }

  const handleImageChange = (e) => {
    const files = Array.from(e.target.files || [])
    if (images.length + files.length > 5) {
      toast.error("Maximum 5 images allowed")
      return
    }
    setImages((prev) => [...prev, ...files])
    e.target.value = ""
  }

  const removeImage = (index) => {
    setImages((prev) => prev.filter((_, i) => i !== index))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setLoading(true)

    try {
      if (!formData.name.trim()) {
        toast.error("Property name is required")
        setLoading(false)
        return
      }
      if (!formData.description.trim()) {
        toast.error("Description is required")
        setLoading(false)
        return
      }
      if (!formData.price || parseFloat(formData.price) <= 0) {
        toast.error("Valid monthly rent is required")
        setLoading(false)
        return
      }
      if (!formData.location.trim()) {
        toast.error("Location is required")
        setLoading(false)
        return
      }
      const totalUnits = Number(formData.totalUnits)
      if (!Number.isSafeInteger(totalUnits) || totalUnits < 1 || totalUnits > 10000) {
        toast.error("Total units must be a whole number between 1 and 10000")
        setLoading(false)
        return
      }

      for (const file of images) {
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) {
          throw new Error('Images must be JPG, PNG, or WebP and no larger than 10 MB')
        }
      }
      const uploaded = await Promise.all(images.map((file) => uploadToImageKit(file, '/rentals/images')))
      const token = await getToken()
      const payload = new FormData()

      payload.append('name', formData.name.trim())
      payload.append('description', formData.description.trim())
      payload.append('location', formData.location.trim())
      payload.append('price', String(formData.price))
      payload.append('totalUnits', String(totalUnits))
      payload.append('bedrooms', formData.bedrooms || '')
      payload.append('bathrooms', formData.bathrooms || '')
      payload.append('viewingFee', formData.viewingFee || '')
      payload.append('isAvailable', String(formData.isAvailable))
      payload.append('imageUrls', JSON.stringify(uploaded.map((item) => item.url)))

      const res = await fetch("/api/store/rentals", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${token}`,
        },
        body: payload,
      })

      if (res.ok) {
        toast.success("Rental listed successfully")
        router.push("/store/rentals")
      } else {
        const error = await res.json().catch(() => ({}))
        toast.error(error.error || "Failed to list rental")
      }
    } catch (err) {
      clientLogger.error("Rental creation error:", err)
      toast.error(err.message || "Something went wrong")
    } finally {
      setLoading(false)
    }
  }

  if (!listingType) return (
    <main className="min-h-screen bg-slate-50 px-4 py-10">
      <div className="mx-auto max-w-3xl">
        <Link href="/store/rentals" className="text-sm text-slate-500 underline">Back to rentals</Link>
        <h1 className="mt-5 text-3xl font-black text-slate-800">What are you listing?</h1>
        <p className="mt-2 text-slate-600">Choose the type of rental to set up.</p>
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <button type="button" onClick={() => setListingType("LONG_TERM")} className="min-h-36 rounded-2xl border bg-white p-6 text-left shadow-xs hover:border-slate-400"><span className="block text-lg font-bold">Long-term rental</span><span className="mt-2 block text-sm text-slate-500">Homes rented by the month, with viewing requests and unit counts.</span></button>
          <Link href="/store/rentals/stays/new" className="min-h-36 rounded-2xl border bg-white p-6 shadow-xs hover:border-slate-400"><span className="block text-lg font-bold">Whole place (short stay)</span><span className="mt-2 block text-sm text-slate-500">A furnished home guests can book by the night.</span></Link>
          <Link href="/store/rentals/stays/new?type=HOTEL" className="min-h-28 rounded-2xl border bg-white p-6 text-left shadow-xs hover:border-slate-400"><span className="block font-bold">Hotel or lodging</span><span className="mt-1 block text-sm text-slate-500">Create a room type with a managed room quantity.</span></Link>
        </div>
      </div>
    </main>
  )

  return (
    <div className="min-h-screen bg-slate-50 py-10 px-4">
      <div className="max-w-3xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold text-slate-800">List New Rental Property</h1>
          <Link
            href="/store/rentals"
            className="text-sm text-slate-500 hover:text-slate-800 underline"
          >
            Back to Rentals
          </Link>
        </div>

        <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-5">
          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">
              Property Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              name="name"
              value={formData.name}
              onChange={handleChange}
              placeholder="e.g. 2BR Bedsitter in Eldoret CBD"
              className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm outline-none focus:border-slate-400"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">
              Location <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              name="location"
              value={formData.location}
              onChange={handleChange}
              placeholder="e.g. Eldoret, Kapsoya"
              className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm outline-none focus:border-slate-400"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">
                Monthly Rent (Ksh) <span className="text-red-500">*</span>
              </label>
              <input
                type="number"
                name="price"
                value={formData.price}
                onChange={handleChange}
                placeholder="15000"
                className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm outline-none focus:border-slate-400"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">
                Viewing / Booking Fee (Ksh)
              </label>
              <input
                type="number"
                name="viewingFee"
                value={formData.viewingFee}
                onChange={handleChange}
                placeholder="1000"
                className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm outline-none focus:border-slate-400"
              />
            </div>
          </div>

          <div>
            <label htmlFor="totalUnits" className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">
              Total comparable units <span className="text-red-500">*</span>
            </label>
            <input
              id="totalUnits"
              type="number"
              name="totalUnits"
              value={formData.totalUnits}
              onChange={handleChange}
              min="1"
              max="10000"
              step="1"
              required
              inputMode="numeric"
              className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm outline-none focus:border-slate-400"
            />
            <p className="mt-1 text-xs text-slate-500">New listings start with all listed units available.</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">
                Bedrooms
              </label>
              <input
                type="number"
                name="bedrooms"
                value={formData.bedrooms}
                onChange={handleChange}
                placeholder="1"
                min="0"
                className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm outline-none focus:border-slate-400"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">
                Bathrooms
              </label>
              <input
                type="number"
                name="bathrooms"
                value={formData.bathrooms}
                onChange={handleChange}
                placeholder="1"
                min="0"
                className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm outline-none focus:border-slate-400"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">
              Description <span className="text-red-500">*</span>
            </label>
            <textarea
              name="description"
              value={formData.description}
              onChange={handleChange}
              rows="4"
              placeholder="Describe the property, amenities, neighborhood, etc."
              className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm outline-none focus:border-slate-400"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
              Images (Max 5)
            </label>
            <div className="flex flex-wrap gap-3">
              {images.map((file, i) => (
                <div key={i} className="relative w-24 h-24 rounded-xl overflow-hidden border border-slate-200">
                  <Image
                    unoptimized
                    width={96}
                    height={96}
                    src={URL.createObjectURL(file)}
                    alt={`Upload ${i + 1}`}
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => removeImage(i)}
                    className="absolute top-1 right-1 bg-black/60 hover:bg-black text-white rounded-full p-1"
                  >
                    <X size={12} />
                  </button>
                </div>
              ))}
              {images.length < 5 && (
                <label className="w-24 h-24 rounded-xl border-2 border-dashed border-slate-300 flex flex-col items-center justify-center cursor-pointer hover:border-slate-400 text-slate-400 hover:text-slate-600">
                  <Upload size={20} />
                  <span className="text-[10px] mt-1">Add</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleImageChange}
                    className="hidden"
                  />
                </label>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="isAvailable"
              name="isAvailable"
              checked={formData.isAvailable}
              onChange={handleChange}
              className="rounded border-slate-300"
            />
            <label htmlFor="isAvailable" className="text-sm text-slate-700">
              Available for immediate booking
            </label>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-slate-900 text-white text-sm font-bold py-3 rounded-xl hover:bg-slate-800 disabled:opacity-50 transition"
          >
            {loading ? "Publishing..." : "Publish Rental Listing"}
          </button>
        </form>
      </div>
    </div>
  )
}
