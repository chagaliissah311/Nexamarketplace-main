"use client"
import { assets } from "@/assets/assets"
import { useCallback, useEffect, useState } from "react"
import clientLogger from '@/lib/clientLogger'
import Image from "next/image"
import toast from "react-hot-toast"
import Loading from "@/components/Loading"
import { useRouter } from "next/navigation"
import { uploadToImageKit } from "@/lib/imageKitClientUpload"
import { useAuth } from "@clerk/nextjs"
import StoreIdentityPhotos from "@/components/StoreIdentityPhotos"

export default function CreateStore() {
  const [alreadySubmitted, setAlreadySubmitted] = useState(false)
  const [status, setStatus] = useState("")
  const [loading, setLoading] = useState(true)
  const [message, setMessage] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const router = useRouter()
  const { userId, isLoaded } = useAuth()
  const [identityPhotos, setIdentityPhotos] = useState({ face: null, front: null, back: null })

  const [storeInfo, setStoreInfo] = useState({
    name: "",
    username: "",
    description: "",
    email: "",
    contact: "",
    address: "",
    town: "",
    city: "",
    subCounty: "",
    storeType: "GENERAL",
    image: null,
    landlordFullName: "",
    nationalIdNumber: "",
    propertyName: "",
    ownershipDetails: "",
    nationalIdFront: null,
    nationalIdBack: null,
    propertyPhoto: null,
    ownershipDocument: null,
  })

  const onChangeHandler = (e) => {
    setStoreInfo({ ...storeInfo, [e.target.name]: e.target.value })
  }

  const fetchSellerStatus = useCallback(async (isPolling = false) => {
    if (!isLoaded || !userId) return
    if (!isPolling) setLoading(true)
    try {
      const res = await fetch("/api/store/create")
      const text = await res.text()
      let data = {}
      try {
        data = text ? JSON.parse(text) : {}
      } catch (err) {
        clientLogger.error('Status check error: Invalid JSON from /api/store/create', text)
      }

      const normalizedStatus = typeof data.status === "string" ? data.status.toLowerCase() : ""
      if (res.ok && normalizedStatus && normalizedStatus !== "not registered") {
        setAlreadySubmitted(true)
        setStatus(normalizedStatus)
        setMessage(
          normalizedStatus === "approved"
            ? "Your store has been approved! Redirecting to dashboard in 5 seconds..."
            : normalizedStatus === "rejected"
            ? "Your store application has been rejected. Please review your documents and resubmit if needed."
            : "Your store application is pending approval. We will notify you once it's reviewed."
        )
      }
    } catch (error) {
      clientLogger.error("Status check error:", error)
    } finally {
      if (!isPolling) setLoading(false)
    }
  }, [isLoaded, userId])

  const onSubmitHandler = async (e) => {
    e.preventDefault()

    if (
      !storeInfo.name ||
      !storeInfo.username ||
      !storeInfo.description ||
      !storeInfo.email ||
      !storeInfo.contact ||
      !storeInfo.address ||
      !storeInfo.city ||
      !storeInfo.subCounty ||
      !storeInfo.town ||
      !storeInfo.storeType || // 🏷️ Validate type selection
      !storeInfo.image
    ) {
      toast.error("All fields are required")
      return
    }

    if (storeInfo.storeType === "RENTALS" && (
      !storeInfo.landlordFullName ||
      !storeInfo.nationalIdNumber ||
      !storeInfo.propertyName ||
      !storeInfo.ownershipDetails ||
      !storeInfo.nationalIdFront ||
      !storeInfo.nationalIdBack ||
      !storeInfo.propertyPhoto ||
      !storeInfo.ownershipDocument
    )) {
      toast.error("All landlord details and verification documents are required for rental stores")
      return
    }

    const formData = new FormData()
    if (storeInfo.storeType === "GENERAL" && (!identityPhotos.face || !identityPhotos.front || !identityPhotos.back)) {
      toast.error("Capture your face photo and upload the front and back of your ID")
      return
    }
    formData.append("name", storeInfo.name)
    formData.append("username", storeInfo.username)
    formData.append("description", storeInfo.description)
    formData.append("email", storeInfo.email)
    formData.append("contact", storeInfo.contact)
    formData.append("address", storeInfo.address)
    formData.append("town", storeInfo.town)
    formData.append("city", storeInfo.city)
    formData.append("subCounty", storeInfo.subCounty)
    formData.append("storeType", storeInfo.storeType) // 🏷️ Pass selection choice onto API boundary

    formData.append("imageUrl", storeInfo.image)
    formData.append("image", storeInfo.image)

    try {
      if (!["image/jpeg", "image/png", "image/webp"].includes(storeInfo.image.type) || storeInfo.image.size > 5 * 1024 * 1024) {
        toast.error("Logo must be a JPG, PNG, or WebP image no larger than 5 MB")
        return
      }

      setSubmitting(true)
      const generalIdentityPhotos = {}
      if (storeInfo.storeType === "GENERAL") {
        if (!userId) throw new Error("Sign in again before submitting your store")
        for (const kind of ["face", "front", "back"]) {
          const uploaded = await uploadToImageKit(identityPhotos[kind], `/verification-documents/${userId}`, { privateFile: true })
          generalIdentityPhotos[kind] = { fileId: uploaded.fileId, filePath: uploaded.filePath }
        }
      }
      const uploads = await Promise.all([
        uploadToImageKit(storeInfo.image, "/stores/logos"),
        ...(storeInfo.storeType === "RENTALS" ? [
          uploadToImageKit(storeInfo.nationalIdFront, "/stores/verification"),
          uploadToImageKit(storeInfo.nationalIdBack, "/stores/verification"),
          uploadToImageKit(storeInfo.propertyPhoto, "/stores/verification"),
          uploadToImageKit(storeInfo.ownershipDocument, "/stores/verification"),
        ] : []),
      ])
      const res = await fetch("/api/store/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: storeInfo.name,
          username: storeInfo.username,
          description: storeInfo.description,
          email: storeInfo.email,
          contact: storeInfo.contact,
          address: storeInfo.address,
          town: storeInfo.town,
          city: storeInfo.city,
          subCounty: storeInfo.subCounty,
          storeType: storeInfo.storeType,
          logoUrl: uploads[0].url,
          ...(storeInfo.storeType === "GENERAL" ? { identityPhotos: generalIdentityPhotos } : {}),
          ...(storeInfo.storeType === "RENTALS" ? {
            landlordFullName: storeInfo.landlordFullName,
            nationalIdNumber: storeInfo.nationalIdNumber,
            propertyName: storeInfo.propertyName,
            ownershipDetails: storeInfo.ownershipDetails,
            nationalIdFrontUrl: uploads[1].url,
            nationalIdBackUrl: uploads[2].url,
            propertyPhotoUrl: uploads[3].url,
            ownershipDocumentUrl: uploads[4].url,
          } : {}),
        }),
      })
      const text = await res.text()
      let data = {}
      try {
        data = text ? JSON.parse(text) : {}
      } catch (err) {
        clientLogger.error('Submit error: Invalid JSON from /api/store/create', text)
      }
      if (res.ok) {
        toast.success(data.message || "Store application submitted")
        setAlreadySubmitted(true)
        setStatus("pending")
        setMessage("Your store application is pending approval. We will notify you once it's reviewed.")
      } else {
        toast.error(data.error || `Failed to submit (status: ${res.status})`)
      }
    } catch (error) {
      clientLogger.error("Store application error:", error)
      toast.error(error.message || "Something went wrong")
    } finally {
      setSubmitting(false)
    }
  }

  useEffect(() => {
    if (isLoaded && userId) fetchSellerStatus()
  }, [fetchSellerStatus, isLoaded, userId])

  useEffect(() => {
    if (status === "approved") {
      const timer = setTimeout(() => {
        router.push("/store")
      }, 5000)
      return () => clearTimeout(timer)
    }
  }, [status, router])

  useEffect(() => {
    if (alreadySubmitted && status === "pending") {
      const interval = setInterval(() => fetchSellerStatus(true), 30000)
      return () => clearInterval(interval)
    }
  }, [alreadySubmitted, status, fetchSellerStatus])

  if (loading) return <Loading />

  return (
    <>
      {!alreadySubmitted ? (
        <div className="mx-6 min-h-[70vh] my-16">
          <form
            onSubmit={onSubmitHandler}
            className="max-w-7xl mx-auto flex flex-col items-start gap-3 text-slate-500"
          >
            <div>
              <h1 className="text-3xl ">
                Add Your <span className="text-slate-800 font-medium">Store</span>
              </h1>
              <p className="max-w-lg">
                To become a seller on NexaAfrica, submit your store details for review. Your store will be activated after admin verification.
              </p>
            </div>

            <label className="mt-10 cursor-pointer">
              Store Logo
              <Image
                unoptimized
                width={64}
                height={64}
                src={storeInfo.image ? URL.createObjectURL(storeInfo.image) : assets.upload_area}
                className="rounded-lg mt-2 h-16 w-auto"
                alt=""
              />
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setStoreInfo({ ...storeInfo, image: e.target.files[0] })}
                hidden
                required
              />
            </label>

            {/* 🏷️ Store Type Selection UI Segment */}
            <p className="mt-6 font-medium text-slate-700">Business Model / Store Type</p>
            <div className="flex flex-col gap-4 w-full max-w-lg">
              <label className={`flex-1 flex items-center justify-between p-4 border rounded-xl cursor-pointer transition-all ${storeInfo.storeType === "GENERAL" ? "border-slate-800 bg-slate-50 text-slate-900 font-medium ring-1 ring-slate-800" : "border-slate-200 hover:border-slate-300"}`}>
                <div className="flex flex-col text-left pr-2">
                  <span className="text-sm font-semibold text-slate-800">General Marketplace</span>
                  <span className="text-[11px] text-slate-400 font-normal mt-0.5">Sell products, services, resources, masterclasses, or art tools</span>
                </div>
                <input
                  type="radio"
                  name="storeType"
                  value="GENERAL"
                  checked={storeInfo.storeType === "GENERAL"}
                  onChange={onChangeHandler}
                  className="accent-slate-800 h-4 w-4 shrink-0"
                />
              </label>

              <label className={`flex-1 flex items-center justify-between p-4 border rounded-xl cursor-pointer transition-all ${storeInfo.storeType === "RENTALS" ? "border-slate-800 bg-slate-50 text-slate-900 font-medium ring-1 ring-slate-800" : "border-slate-200 hover:border-slate-300"}`}>
                <div className="flex flex-col text-left pr-2">
                  <span className="text-sm font-semibold text-slate-800">Kenyan Rentals</span>
                  <span className="text-[11px] text-slate-400 font-normal mt-0.5">Housing structures, student bedsitters, apartments</span>
                </div>
                <input
                  type="radio"
                  name="storeType"
                  value="RENTALS"
                  checked={storeInfo.storeType === "RENTALS"}
                  onChange={onChangeHandler}
                  className="accent-slate-800 h-4 w-4 shrink-0"
                />
              </label>
            </div>

            <p className="mt-4">Username</p>
            <input
              name="username"
              onChange={onChangeHandler}
              value={storeInfo.username}
              type="text"
              placeholder="Enter your store username"
              className="border border-slate-300 outline-slate-400 w-full max-w-lg p-2 rounded"
              required
            />

            <p>Name</p>
            <input
              name="name"
              onChange={onChangeHandler}
              value={storeInfo.name}
              type="text"
              placeholder="Enter your store name"
              className="border border-slate-300 outline-slate-400 w-full max-w-lg p-2 rounded"
              required
            />

            <p>Description</p>
            <textarea
              name="description"
              onChange={onChangeHandler}
              value={storeInfo.description}
              rows={5}
              placeholder="Enter your store description"
              className="border border-slate-300 outline-slate-400 w-full max-w-lg p-2 rounded resize-none"
              required
            />

            <p>Email</p>
            <input
              name="email"
              onChange={onChangeHandler}
              value={storeInfo.email}
              type="email"
              placeholder="Enter your store email"
              className="border border-slate-300 outline-slate-400 w-full max-w-lg p-2 rounded"
              required
            />

            <p>Contact Number</p>
            <input
              name="contact"
              onChange={onChangeHandler}
              value={storeInfo.contact}
              type="text"
              placeholder="Enter your store contact number"
              className="border border-slate-300 outline-slate-400 w-full max-w-lg p-2 rounded"
              required
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <p>Town</p>
                <input
                  name="town"
                  onChange={onChangeHandler}
                  value={storeInfo.town}
                  type="text"
                  placeholder="Town"
                  className="border border-slate-300 outline-slate-400 w-full p-2 rounded"
                  required
                />
              </div>
              <div>
                <p>City</p>
                <input
                  name="city"
                  onChange={onChangeHandler}
                  value={storeInfo.city}
                  type="text"
                  placeholder="City"
                  className="border border-slate-300 outline-slate-400 w-full p-2 rounded"
                  required
                />
              </div>
              <div>
                <p>Subcounty</p>
                <input
                  name="subCounty"
                  onChange={onChangeHandler}
                  value={storeInfo.subCounty}
                  type="text"
                  placeholder="Subcounty"
                  className="border border-slate-300 outline-slate-400 w-full p-2 rounded"
                  required
                />
              </div>
            </div>
            <p className="mt-4">Address</p>
            <textarea
              name="address"
              onChange={onChangeHandler}
              value={storeInfo.address}
              rows={5}
              placeholder="Enter your store address"
              className="border border-slate-300 outline-slate-400 w-full max-w-lg p-2 rounded resize-none"
              required
            />

            {storeInfo.storeType === "GENERAL" && <StoreIdentityPhotos value={identityPhotos} onChange={setIdentityPhotos} disabled={submitting} />}

            {storeInfo.storeType === "RENTALS" && (
              <div className="mt-6 w-full max-w-lg space-y-4 rounded-xl border border-amber-200 bg-amber-50 p-5">
                <div>
                  <h2 className="text-lg font-semibold text-slate-800">Landlord verification</h2>
                  <p className="mt-1 text-sm text-slate-600">Provide property ownership details and supporting documents for rental listings.</p>
                </div>
                <div>
                  <p>Landlord full name</p>
                  <input name="landlordFullName" onChange={onChangeHandler} value={storeInfo.landlordFullName} className="border border-slate-300 outline-slate-400 w-full p-2 rounded" required />
                </div>
                <div>
                  <p>National ID number</p>
                  <input name="nationalIdNumber" onChange={onChangeHandler} value={storeInfo.nationalIdNumber} className="border border-slate-300 outline-slate-400 w-full p-2 rounded" required />
                </div>
                <div>
                  <p>Property name</p>
                  <input name="propertyName" onChange={onChangeHandler} value={storeInfo.propertyName} className="border border-slate-300 outline-slate-400 w-full p-2 rounded" required />
                </div>
                <div>
                  <p>Ownership details</p>
                  <textarea name="ownershipDetails" onChange={onChangeHandler} value={storeInfo.ownershipDetails} rows={3} className="border border-slate-300 outline-slate-400 w-full p-2 rounded resize-none" required />
                </div>
                {[
                  ["nationalIdFront", "National ID front", "image/*,.pdf"],
                  ["nationalIdBack", "National ID back", "image/*,.pdf"],
                  ["propertyPhoto", "Property photo", "image/*"],
                  ["ownershipDocument", "Ownership document", "image/*,.pdf"],
                ].map(([name, label, accept]) => (
                  <div key={name}>
                    <p>{label}</p>
                    <input type="file" accept={accept} onChange={(e) => setStoreInfo({ ...storeInfo, [name]: e.target.files?.[0] || null })} className="block w-full text-sm" required />
                  </div>
                ))}
              </div>
            )}

            <button disabled={submitting} className="bg-slate-800 text-white px-12 py-2 rounded mt-10 mb-40 active:scale-95 hover:bg-slate-900 disabled:cursor-not-allowed disabled:opacity-60 transition">
              {submitting ? "Uploading logo and submitting..." : "Submit Application"}
            </button>
          </form>
        </div>
      ) : (
        <div className="min-h-[80vh] flex flex-col items-center justify-center">
          <p className="sm:text-2xl lg:text-3xl mx-5 font-semibold text-slate-500 text-center max-w-2xl">
            {message}
          </p>
          {status === "approved" && (
            <>
              <p className="mt-5 text-slate-400">
                redirecting to dashboard in <span className="font-semibold">5 seconds</span>
              </p>
              <button
                onClick={() => router.push("/store")}
                className="mt-4 bg-slate-800 text-white px-6 py-2 rounded hover:bg-slate-900 transition"
              >
                Go to Dashboard Now
              </button>
            </>
          )}
        </div>
      )}
    </>
  )
}
