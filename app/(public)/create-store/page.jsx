"use client"
import { assets } from "@/assets/assets"
import { useEffect, useState } from "react"
import clientLogger from '@/lib/clientLogger'
import Image from "next/image"
import toast from "react-hot-toast"
import Loading from "@/components/Loading"
import { useRouter } from "next/navigation"

export default function CreateStore() {
  const [alreadySubmitted, setAlreadySubmitted] = useState(false)
  const [status, setStatus] = useState("")
  const [loading, setLoading] = useState(true)
  const [message, setMessage] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [validationError, setValidationError] = useState("")
  const router = useRouter()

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
    nationalIdFront: null,
    nationalIdBack: null,
    propertyPhoto: null,
    ownershipDocument: null,
    landlordFullName: "",
    nationalIdNumber: "",
    propertyName: "",
    ownershipDetails: "",
  })

  const onChangeHandler = (e) => {
    setStoreInfo({ ...storeInfo, [e.target.name]: e.target.value })
  }

  const uploadDirect = async (file, folder) => {
    const authResponse = await fetch('/api/store/upload-auth', { cache: 'no-store' })
    const authData = await authResponse.json().catch(() => ({}))
    if (!authResponse.ok) throw new Error(authData.error || 'Unable to authorize upload')
    const upload = new FormData()
    upload.append('file', file)
    upload.append('fileName', `${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '-')}`)
    upload.append('publicKey', authData.publicKey)
    upload.append('signature', authData.signature)
    upload.append('expire', String(authData.expire))
    upload.append('token', authData.token)
    upload.append('folder', folder)
    upload.append('useUniqueFileName', 'true')
    const response = await fetch(authData.uploadEndpoint, { method: 'POST', body: upload })
    const data = await response.json().catch(() => ({}))
    if (!response.ok || !data.url) throw new Error(data.message || 'File upload failed')
    return data.url
  }

  const fetchSellerStatus = async (isPolling = false) => {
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

      if (res.ok && data.status && data.status !== "not registered") {
        setAlreadySubmitted(true)
        setStatus(data.status)
        setMessage(
          data.status === "approved"
            ? "Your store has been approved! Redirecting to dashboard in 5 seconds..."
            : data.status === "rejected"
            ? "Your store application has been rejected. Please review your documents and resubmit if needed."
            : "Your store application is pending approval. We will notify you once it's reviewed."
        )
      }
    } catch (error) {
      clientLogger.error("Status check error:", error)
    } finally {
      if (!isPolling) setLoading(false)
    }
  }

  const onSubmitHandler = async (e) => {
    e.preventDefault()
    setValidationError("")
    const requiredFields = [
      ['Store logo', storeInfo.image], ['Username', storeInfo.username], ['Store name', storeInfo.name],
      ['Description', storeInfo.description], ['Email', storeInfo.email], ['Contact number', storeInfo.contact],
      ['Town', storeInfo.town], ['City', storeInfo.city], ['Subcounty', storeInfo.subCounty], ['Address', storeInfo.address],
    ]
    if (storeInfo.storeType === 'RENTALS') requiredFields.push(
      ['Landlord legal name', storeInfo.landlordFullName], ['National ID number', storeInfo.nationalIdNumber],
      ['Property name', storeInfo.propertyName], ['Ownership details', storeInfo.ownershipDetails],
      ['ID front photo', storeInfo.nationalIdFront], ['ID back photo', storeInfo.nationalIdBack],
      ['Property photo', storeInfo.propertyPhoto], ['Ownership PDF', storeInfo.ownershipDocument],
    )
    const missing = requiredFields.filter(([, value]) => !value || (typeof value === 'string' && !value.trim())).map(([label]) => label)
    if (missing.length) {
      const message = `Complete these fields: ${missing.join(', ')}`
      setValidationError(message)
      toast.error(message)
      return
    }

    const payload = {
      name: storeInfo.name, username: storeInfo.username, description: storeInfo.description,
      email: storeInfo.email, contact: storeInfo.contact, address: storeInfo.address,
      town: storeInfo.town, city: storeInfo.city, subCounty: storeInfo.subCounty,
      storeType: storeInfo.storeType, landlordFullName: storeInfo.landlordFullName,
      nationalIdNumber: storeInfo.nationalIdNumber, propertyName: storeInfo.propertyName,
      ownershipDetails: storeInfo.ownershipDetails,
    }
    try {
      setSubmitting(true)
      if (storeInfo.image.size > 10 * 1024 * 1024) throw new Error('Store logo must be under 10 MB')
      payload.logoUrl = await uploadDirect(storeInfo.image, '/logos')
      if (storeInfo.storeType === 'RENTALS') {
        const imageTypes = ['image/jpeg', 'image/png', 'image/webp']
        for (const file of [storeInfo.nationalIdFront, storeInfo.nationalIdBack, storeInfo.propertyPhoto]) {
          if (!imageTypes.includes(file.type) || file.size > 10 * 1024 * 1024) throw new Error('Verification images must be JPG, PNG, or WebP under 10 MB')
        }
        if (storeInfo.ownershipDocument.type !== 'application/pdf' || storeInfo.ownershipDocument.size > 15 * 1024 * 1024) throw new Error('Ownership document must be a PDF under 15 MB')
        const [nationalIdFrontUrl, nationalIdBackUrl, propertyPhotoUrl, ownershipDocumentUrl] = await Promise.all([
          uploadDirect(storeInfo.nationalIdFront, '/landlord-verification/id'),
          uploadDirect(storeInfo.nationalIdBack, '/landlord-verification/id'),
          uploadDirect(storeInfo.propertyPhoto, '/landlord-verification/property'),
          uploadDirect(storeInfo.ownershipDocument, '/landlord-verification/ownership'),
        ])
        Object.assign(payload, { nationalIdFrontUrl, nationalIdBackUrl, propertyPhotoUrl, ownershipDocumentUrl })
      }
      const res = await fetch("/api/store/create", {
        method: "POST",
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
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
      toast.error(error.message || "Something went wrong")
    } finally {
      setSubmitting(false)
    }
  }

  useEffect(() => {
    fetchSellerStatus()
  }, [])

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
      const interval = setInterval(() => fetchSellerStatus(true), 5000)
      return () => clearInterval(interval)
    }
  }, [alreadySubmitted, status])

  if (loading) return <Loading />

  return (
    <>
      {!alreadySubmitted ? (
        <div className="mx-6 min-h-[70vh] my-16">
          <form
            onSubmit={onSubmitHandler}
            noValidate
            className="max-w-7xl mx-auto flex flex-col items-start gap-3 text-slate-500"
          >
            <div>
              <h1 className="text-3xl ">
                Add Your <span className="text-slate-800 font-medium">Store</span>
              </h1>
              <p className="max-w-lg">
                To become a seller on NexaAfriqa, submit your store details for review. Your store will be activated after admin verification.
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
            <div className="flex flex-col sm:flex-row gap-4 w-full max-w-lg">
              <label className={`flex-1 flex items-center justify-between p-4 border rounded-xl cursor-pointer transition-all ${storeInfo.storeType === "GENERAL" ? "border-slate-800 bg-slate-50 text-slate-900 font-medium ring-1 ring-slate-800" : "border-slate-200 hover:border-slate-300"}`}>
                <div className="flex flex-col text-left pr-2">
                  <span className="text-sm font-semibold text-slate-800">General Marketplace</span>
                  <span className="text-[11px] text-slate-400 font-normal mt-0.5">Digital resources, masterclasses, physical art tools</span>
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

            {storeInfo.storeType === "RENTALS" && (
              <fieldset className="mt-6 w-full max-w-lg space-y-4 rounded-xl border border-amber-200 bg-amber-50 p-4">
                <legend className="px-1 font-semibold text-slate-800">Landlord verification documents</legend>
                <p className="text-xs text-slate-600">Required for rental listings. Documents upload directly to managed storage before the application is submitted.</p>
                <input name="landlordFullName" value={storeInfo.landlordFullName} onChange={onChangeHandler} placeholder="Landlord full legal name" className="w-full rounded border border-slate-300 bg-white p-2" required />
                <input name="nationalIdNumber" value={storeInfo.nationalIdNumber} onChange={onChangeHandler} placeholder="Kenyan national ID number" inputMode="numeric" className="w-full rounded border border-slate-300 bg-white p-2" required />
                <input name="propertyName" value={storeInfo.propertyName} onChange={onChangeHandler} placeholder="Property name or estate" className="w-full rounded border border-slate-300 bg-white p-2" required />
                <textarea name="ownershipDetails" value={storeInfo.ownershipDetails} onChange={onChangeHandler} placeholder="Explain your ownership or authority to list this property" rows={3} className="w-full rounded border border-slate-300 bg-white p-2" required />
                <label className="block text-sm">Kenyan national ID photo (front)<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setStoreInfo({ ...storeInfo, nationalIdFront: e.target.files[0] })} className="mt-1 block w-full text-xs" required /></label>
                <label className="block text-sm">Kenyan national ID photo (back)<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setStoreInfo({ ...storeInfo, nationalIdBack: e.target.files[0] })} className="mt-1 block w-full text-xs" required /></label>
                <label className="block text-sm">Property photo<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setStoreInfo({ ...storeInfo, propertyPhoto: e.target.files[0] })} className="mt-1 block w-full text-xs" required /></label>
                <label className="block text-sm">Property ownership document (PDF)<input type="file" accept="application/pdf" onChange={(e) => setStoreInfo({ ...storeInfo, ownershipDocument: e.target.files[0] })} className="mt-1 block w-full text-xs" required /></label>
              </fieldset>
            )}

            <div className="mt-10 mb-40 w-full max-w-lg">
              {validationError && <p role="alert" className="mb-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-700">{validationError}</p>}
              <button type="submit" disabled={submitting} className="w-full bg-slate-800 text-white px-12 py-2 rounded active:scale-95 hover:bg-slate-900 transition disabled:cursor-not-allowed disabled:opacity-60">
                {submitting ? 'Uploading documents…' : 'Submit Application'}
              </button>
            </div>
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
