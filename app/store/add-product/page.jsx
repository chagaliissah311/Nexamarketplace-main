'use client'
import { assets, categories } from "@/assets/assets"
import Image from "next/image"
import { useState, useEffect } from "react"
import { toast } from "react-hot-toast"
import clientLogger from '@/lib/clientLogger'
import { uploadToImageKit } from '@/lib/imageKitClientUpload'

export default function StoreAddProduct() {
    const [images, setImages] = useState({ 1: null, 2: null, 3: null, 4: null })
    const [videos, setVideos] = useState({ 1: null })
    const [storeType, setStoreType] = useState("GENERAL") // ⚡ ADDED: State to track landlord vs general merchant status
    
    const [productInfo, setProductInfo] = useState({
        name: "",
        description: "",
        mrp: 0,
        price: 0,
        category: "",
        subCategory: "",
        type: "DIGITAL_DOWNLOAD",
        isAvailable: true,
        isCustomService: false,
        eventDate: "",
        eventVenue: "",
        maxCapacity: "",
        downloadUrl: "",
        ticketTierName: "Standard Admission",
        ticketTierPrice: "",
        ticketTierCapacity: "",
        allowWaitlist: true,
        allowCancellation: true,
        cancellationPolicy: "Refunds available up to 24 hours before the event.",
        refundPolicy: "Tickets are refundable before the event starts if canceled within 24 hours.",
        reminderEnabled: true,
        calendarIntegration: true
    })
    const [loading, setLoading] = useState(false)
    const [formMessage, setFormMessage] = useState(null)

    // ⚡ ADDED: Fetch the store configuration layout on mount
    useEffect(() => {
        const fetchStoreProfile = async () => {
            try {
                const res = await fetch("/api/store")
                if (res.ok) {
                    const data = await res.json()
                    const type = data?.store?.storeType || "GENERAL"
                    setStoreType(type)
                    
                    // If it's a rental workspace, auto-select the database category immediately
                    if (type === "RENTALS") {
                        setProductInfo(prev => ({ ...prev, category: "KENYAN_RENTAL_HOUSES" }))
                    }
                }
            } catch (err) {
                clientLogger.error("Error reading store type boundary context:", err)
            }
        }
        fetchStoreProfile()
    }, [])

    const onChangeHandler = (e) => {
        const { name, value, type, checked } = e.target
        setProductInfo((current) => ({
            ...current,
            [name]: type === 'checkbox' ? checked : value,
            ...(name === 'type' ? { isCustomService: value === 'IN_PERSON_SESSION' } : {}),
        }))
    }

    const onSubmitHandler = async (e) => {
        e.preventDefault()
        setFormMessage(null)

        const price = Number(productInfo.price)
        if (!productInfo.name.trim() || !productInfo.description.trim() || !productInfo.category || !Number.isFinite(price) || price <= 0) {
            const message = "Add a name, description, category, and a price greater than zero."
            setFormMessage({ type: "error", text: message })
            toast.error(message)
            return
        }

        setLoading(true)

        try {
            const imageFiles = Object.values(images).filter(Boolean)
            const videoFiles = Object.values(videos).filter(Boolean)
            for (const file of imageFiles) {
                if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type) || file.size > 10 * 1024 * 1024) throw new Error('Images must be JPG, PNG, WebP or GIF and no larger than 10 MB')
            }
            for (const file of videoFiles) {
                if (!['video/mp4', 'video/quicktime', 'video/webm'].includes(file.type) || file.size > 25 * 1024 * 1024) throw new Error('Video must be MP4, MOV or WebM and no larger than 25 MB')
            }
            const uploadedImages = await Promise.all(imageFiles.map(file => uploadToImageKit(file, '/products/images')))
            const uploadedVideos = await Promise.all(videoFiles.map(file => uploadToImageKit(file, '/products/videos')))
            const payload = {
                ...productInfo,
                images: uploadedImages.map(item => item.url),
                videoPreviews: uploadedVideos.map(item => item.url),
            }

             const res = await fetch("/api/store/product", {
                 method: "POST",
                 headers: { 'Content-Type': 'application/json' },
                 body: JSON.stringify(payload)
             })

            const data = await res.json().catch(() => ({}))
            
            if (res.ok) {
                toast.success(storeType === "RENTALS" ? "Rental property added successfully!" : "Product added successfully!")
                setFormMessage({ type: "success", text: storeType === "RENTALS" ? "Rental property published successfully." : "Product added successfully." })
                setProductInfo({
                    name: "", description: "", mrp: 0, price: 0, 
                    category: storeType === "RENTALS" ? "KENYAN_RENTAL_HOUSES" : "", 
                    subCategory: "", type: "DIGITAL_DOWNLOAD",
                    isAvailable: true, isCustomService: false, eventDate: "", eventVenue: "", maxCapacity: "", downloadUrl: "", ticketTierName: "Standard Admission", ticketTierPrice: "", ticketTierCapacity: "", allowWaitlist: true, allowCancellation: true, cancellationPolicy: "Refunds available up to 24 hours before the event.", refundPolicy: "Tickets are refundable before the event starts if canceled within 24 hours.", reminderEnabled: true, calendarIntegration: true
                })
                setImages({ 1: null, 2: null, 3: null, 4: null })
                setVideos({ 1: null })
            } else {
                const message = data.error || `Failed to add product (status ${res.status})`
                setFormMessage({ type: "error", text: message })
                toast.error(message)
            }
        } catch (error) {
            clientLogger.error("Error submitting store product form:", error)
            const message = error.message || "Something went wrong"
            setFormMessage({ type: "error", text: message })
            toast.error(message)
        } finally {
            setLoading(false)
        }
    }

    const filteredCategories = storeType === "RENTALS"
        ? categories.filter(cat => cat === "KENYAN_RENTAL_HOUSES")
        : categories.filter(cat => cat !== "KENYAN_RENTAL_HOUSES");

    return (
        <form onSubmit={onSubmitHandler} noValidate className="text-slate-500 mb-28">
            <h1 className="text-2xl">
                Add New {storeType === "RENTALS" ? <span className="text-slate-800 font-medium">Rental Property</span> : <span className="text-slate-800 font-medium">Product</span>}
            </h1>
            
            <p className="mt-7">Product Images</p>
            <div className="flex gap-3 mt-4 flex-wrap">
                {Object.keys(images).map((key) => (
                    <label key={key} htmlFor={`upload_images_${key}`}>
                        <Image
                          unoptimized
                          width={240}
                          height={240}
                          src={images[key] ? URL.createObjectURL(images[key]) : assets.upload_area}
                          alt=""
                          className="h-15 w-auto border border-slate-200 rounded cursor-pointer object-cover"
                        />
                        <input type="file" accept='image/*' id={`upload_images_${key}`} 
                            onChange={e => setImages({ ...images, [key]: e.target.files[0] })} hidden />
                    </label>
                ))}
            </div>

            {storeType !== "RENTALS" && (
                <>
                    <p className="mt-4">Video Previews (Optional)</p>
                    <div className="flex gap-3 mt-2 flex-wrap">
                        {Object.keys(videos).map((key) => (
                            <label key={key} htmlFor={`upload_videos_${key}`}>
                                <div className="h-15 w-28 border border-slate-200 rounded cursor-pointer flex items-center justify-center bg-slate-50">
                                    {videos[key] ? <span className="text-xs">✓ Added</span> : '+ Add Video'}
                                </div>
                                <input type="file" accept='video/*' id={`upload_videos_${key}`} 
                                    onChange={e => setVideos({ ...videos, [key]: e.target.files[0] })} hidden />
                            </label>
                        ))}
                    </div>
                </>
            )}

            <label className="flex flex-col gap-2 my-4">
                {storeType === "RENTALS" ? "Property Title" : "Name"}
                <input type="text" name="name" onChange={onChangeHandler} value={productInfo.name} 
                    placeholder={storeType === "RENTALS" ? "e.g. Luxury 2BR Apartment, Kapsoya" : "Enter product name"} className="w-full max-w-sm p-2 px-4 outline-none border border-slate-200 rounded" required />
            </label>

            <label className="flex flex-col gap-2 my-4">
                Description
                <textarea name="description" onChange={onChangeHandler} value={productInfo.description} 
                    placeholder={storeType === "RENTALS" ? "Describe amenities, water access, electricity structure etc." : "Enter product description"} rows={5} className="w-full max-w-sm p-2 px-4 outline-none border border-slate-200 rounded resize-none" required />
            </label>

            <div className="flex gap-5">
                <label className="flex flex-col gap-2">
                    {storeType === "RENTALS" ? "Security Deposit (Optional)" : "MRP (kshs)"}
                    <input type="number" name="mrp" onChange={onChangeHandler} value={productInfo.mrp} 
                        placeholder="0" className="w-full max-w-45 p-2 px-4 outline-none border border-slate-200 rounded" />
                </label>
                <label className="flex flex-col gap-2">
                    {storeType === "RENTALS" ? "Monthly Rent (kshs)" : "Offer Price (kshs)"}
                    <input type="number" min="0.01" step="0.01" name="price" onChange={onChangeHandler} value={productInfo.price}
                        placeholder="0" className="w-full max-w-45 p-2 px-4 outline-none border border-slate-200 rounded" required />
                </label>
            </div>

            <label className="flex flex-col gap-2 my-4">
                Category
                <select name="category" onChange={onChangeHandler} value={productInfo.category} 
                    className="w-full max-w-sm p-2 px-4 outline-none border border-slate-200 rounded" required>
                    {storeType !== "RENTALS" && <option value="">Select a category</option>}
                    {filteredCategories.map((category) => (
                        <option key={category} value={category}>{category.replace(/_/g, ' ')}</option>
                    ))}
                </select>
            </label>

            <label className="flex flex-col gap-2 my-4">
                {storeType === "RENTALS" ? "Specific Location / Neighborhood" : "Sub-Category (Optional)"}
                <input type="text" name="subCategory" onChange={onChangeHandler} value={productInfo.subCategory} 
                    placeholder={storeType === "RENTALS" ? "e.g. Eldoret CBD, near Rupa Mall" : "e.g., Screenwriting, Vocal Coaching"} className="w-full max-w-sm p-2 px-4 outline-none border border-slate-200 rounded" />
            </label>

            {storeType !== "RENTALS" ? (
                <label className="flex flex-col gap-2 my-4">
                    Product Type
                    <select name="type" onChange={onChangeHandler} value={productInfo.type} className="w-full max-w-sm p-2 px-4 outline-none border border-slate-200 rounded" required>
                        <option value="DIGITAL_DOWNLOAD">DIGITAL DOWNLOAD</option>
                        <option value="SUBSCRIPTION">SUBSCRIPTION</option>
                        <option value="IN_PERSON_SESSION">ENTERTAINMENT SERVICE — 50% DEPOSIT</option>
                    </select>
                </label>
            ) : (
                /* Hidden safe fallback overrides to prevent Prisma model schema constraints from breaking */
                <input type="hidden" name="type" value="DIGITAL_DOWNLOAD" />
            )}

            {productInfo.isCustomService && <p className="max-w-lg rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">Customers request a quote for this service. They pay 50% when they accept your quote, then pay the balance after approving the completed work. Use the organizer portal for event tickets.</p>}

            <div className="flex gap-4 my-4">
                <label className="flex items-center gap-2">
                    <input type="checkbox" name="isAvailable" checked={productInfo.isAvailable} 
                        onChange={onChangeHandler} className="w-4 h-4" />
                    {storeType === "RENTALS" ? "Vacant & Available for Immediate Move-in" : "Available for booking"}
                </label>
            </div>

            {formMessage && (
                <p
                    role={formMessage.type === "error" ? "alert" : "status"}
                    className={`mt-6 max-w-lg rounded-lg border px-4 py-3 text-sm ${formMessage.type === "error" ? "border-red-200 bg-red-50 text-red-700" : "border-emerald-200 bg-emerald-50 text-emerald-700"}`}
                >
                    {formMessage.text}
                </p>
            )}

            <button type="submit" data-testid="submit-product" disabled={loading} aria-busy={loading} className="bg-slate-800 text-white px-6 mt-7 py-2 hover:bg-slate-900 rounded transition disabled:cursor-not-allowed disabled:opacity-50">
                {loading ? "Submitting..." : storeType === "RENTALS" ? "Publish Housing Listing" : "Add Product"}
            </button>
        </form>
    )
}
