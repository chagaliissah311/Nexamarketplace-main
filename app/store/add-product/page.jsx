'use client'
import { assets, categories } from "@/assets/assets"
import Image from "next/image"
import { useState, useEffect } from "react"
import { toast } from "react-hot-toast"
import clientLogger from '@/lib/clientLogger'

export default function StoreAddProduct() {
    const entertainmentTypes = ["DIGITAL_DOWNLOAD", "LIVE_STREAM_EVENT", "IN_PERSON_SESSION", "SUBSCRIPTION"];
    
    const [images, setImages] = useState({ 1: null, 2: null, 3: null, 4: null })
    const [videos, setVideos] = useState({ 1: null, 2: null })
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
        setProductInfo({ 
            ...productInfo, 
            [name]: type === 'checkbox' ? checked : value 
        })
    }

    const onSubmitHandler = async (e) => {
        e.preventDefault()
        setLoading(true)
        
        try {
            const formData = new FormData()
            formData.append("name", productInfo.name)
            formData.append("description", productInfo.description)
            formData.append("mrp", productInfo.mrp)
            formData.append("price", productInfo.price)
            formData.append("category", productInfo.category)
            formData.append("subCategory", productInfo.subCategory)
            formData.append("type", productInfo.type)
            formData.append("isAvailable", productInfo.isAvailable)
            
            if (productInfo.eventDate) {
                formData.append("eventDate", productInfo.eventDate)
            }
            if (productInfo.maxCapacity) {
                formData.append("maxCapacity", productInfo.maxCapacity)
            }
            if (productInfo.downloadUrl) {
                formData.append("downloadUrl", productInfo.downloadUrl)
            }
            if (productInfo.eventVenue) {
                formData.append("eventVenue", productInfo.eventVenue)
            }
            if (productInfo.ticketTierName) {
                formData.append("ticketTierName", productInfo.ticketTierName)
            }
            if (productInfo.ticketTierPrice) {
                formData.append("ticketTierPrice", productInfo.ticketTierPrice)
            }
            if (productInfo.ticketTierCapacity) {
                formData.append("ticketTierCapacity", productInfo.ticketTierCapacity)
            }
            formData.append("allowWaitlist", String(productInfo.allowWaitlist))
            formData.append("allowCancellation", String(productInfo.allowCancellation))
            if (productInfo.cancellationPolicy) {
                formData.append("cancellationPolicy", productInfo.cancellationPolicy)
            }
            if (productInfo.refundPolicy) {
                formData.append("refundPolicy", productInfo.refundPolicy)
            }
            formData.append("reminderEnabled", String(productInfo.reminderEnabled))
            formData.append("calendarIntegration", String(productInfo.calendarIntegration))

            Object.entries(images).forEach(([key, file]) => {
                if (file) formData.append(`images_${key}`, file)
            })

            Object.entries(videos).forEach(([key, file]) => {
                if (file) formData.append(`videoPreviews_${key}`, file)
            })

             const res = await fetch("/api/store/product", {
                 method: "POST",
                 body: formData
             })

            const data = await res.json()
            
            if (res.ok) {
                toast.success(storeType === "RENTALS" ? "Rental property added successfully!" : "Product added successfully!")
                setProductInfo({
                    name: "", description: "", mrp: 0, price: 0, 
                    category: storeType === "RENTALS" ? "KENYAN_RENTAL_HOUSES" : "", 
                    subCategory: "", type: "DIGITAL_DOWNLOAD",
                    isAvailable: true, eventDate: "", eventVenue: "", maxCapacity: "", downloadUrl: "", ticketTierName: "Standard Admission", ticketTierPrice: "", ticketTierCapacity: "", allowWaitlist: true, allowCancellation: true, cancellationPolicy: "Refunds available up to 24 hours before the event.", refundPolicy: "Tickets are refundable before the event starts if canceled within 24 hours.", reminderEnabled: true, calendarIntegration: true
                })
                setImages({ 1: null, 2: null, 3: null, 4: null })
                setVideos({ 1: null, 2: null })
            } else {
                toast.error(data.error || "Failed to add product")
            }
        } catch (error) {
            clientLogger.error("Error submitting store product form:", error)
            toast.error("Something went wrong")
        } finally {
            setLoading(false)
        }
    }

    // ⚡ ADDED: Compute filtered options list matching store profile settings
    const filteredCategories = storeType === "RENTALS" 
        ? categories.filter(cat => cat === "KENYAN_RENTAL_HOUSES")
        : categories.filter(cat => cat !== "KENYAN_RENTAL_HOUSES");

    return (
        <form onSubmit={onSubmitHandler} className="text-slate-500 mb-28">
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
                    <input type="number" name="price" onChange={onChangeHandler} value={productInfo.price} 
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
                <>
                    <label className="flex flex-col gap-2 my-4">
                        Service Type
                        <select name="type" onChange={onChangeHandler} value={productInfo.type} 
                            className="w-full max-w-sm p-2 px-4 outline-none border border-slate-200 rounded" required>
                            {entertainmentTypes.map((type) => (
                                <option key={type} value={type}>{type.replace(/_/g, ' ')}</option>
                            ))}
                        </select>
                    </label>

                    {productInfo.type === "IN_PERSON_SESSION" && (
                        <>
                            <label className="flex flex-col gap-2 my-4">
                                Event Date (for live sessions)
                                <input type="datetime-local" name="eventDate" onChange={onChangeHandler} value={productInfo.eventDate} 
                                    className="w-full max-w-sm p-2 px-4 outline-none border border-slate-200 rounded" />
                            </label>
                            <label className="flex flex-col gap-2 my-4">
                                Event Venue
                                <input type="text" name="eventVenue" onChange={onChangeHandler} value={productInfo.eventVenue} 
                                    placeholder="Venue or link" className="w-full max-w-sm p-2 px-4 outline-none border border-slate-200 rounded" />
                            </label>
                            <label className="flex flex-col gap-2 my-4">
                                Max Capacity
                                <input type="number" name="maxCapacity" onChange={onChangeHandler} value={productInfo.maxCapacity} 
                                    placeholder="Max attendees" className="w-full max-w-sm p-2 px-4 outline-none border border-slate-200 rounded" />
                            </label>
                            <label className="flex flex-col gap-2 my-4">
                                Ticket Tier Name
                                <input type="text" name="ticketTierName" onChange={onChangeHandler} value={productInfo.ticketTierName} 
                                    className="w-full max-w-sm p-2 px-4 outline-none border border-slate-200 rounded" />
                            </label>
                            <label className="flex flex-col gap-2 my-4">
                                Ticket Tier Price
                                <input type="number" name="ticketTierPrice" onChange={onChangeHandler} value={productInfo.ticketTierPrice} 
                                    placeholder="0" className="w-full max-w-sm p-2 px-4 outline-none border border-slate-200 rounded" />
                            </label>
                            <label className="flex flex-col gap-2 my-4">
                                Ticket Tier Capacity
                                <input type="number" name="ticketTierCapacity" onChange={onChangeHandler} value={productInfo.ticketTierCapacity} 
                                    placeholder="Optional" className="w-full max-w-sm p-2 px-4 outline-none border border-slate-200 rounded" />
                            </label>
                            <div className="flex gap-4 my-4 flex-wrap">
                                <label className="flex items-center gap-2"><input type="checkbox" name="allowWaitlist" checked={productInfo.allowWaitlist} onChange={onChangeHandler} className="w-4 h-4" />Allow waitlist</label>
                                <label className="flex items-center gap-2"><input type="checkbox" name="allowCancellation" checked={productInfo.allowCancellation} onChange={onChangeHandler} className="w-4 h-4" />Allow cancellation</label>
                                <label className="flex items-center gap-2"><input type="checkbox" name="reminderEnabled" checked={productInfo.reminderEnabled} onChange={onChangeHandler} className="w-4 h-4" />Enable reminders</label>
                                <label className="flex items-center gap-2"><input type="checkbox" name="calendarIntegration" checked={productInfo.calendarIntegration} onChange={onChangeHandler} className="w-4 h-4" />Calendar integration</label>
                            </div>
                            <label className="flex flex-col gap-2 my-4">
                                Cancellation Policy
                                <input type="text" name="cancellationPolicy" onChange={onChangeHandler} value={productInfo.cancellationPolicy} 
                                    className="w-full max-w-sm p-2 px-4 outline-none border border-slate-200 rounded" />
                            </label>
                            <label className="flex flex-col gap-2 my-4">
                                Refund Policy
                                <input type="text" name="refundPolicy" onChange={onChangeHandler} value={productInfo.refundPolicy} 
                                    className="w-full max-w-sm p-2 px-4 outline-none border border-slate-200 rounded" />
                            </label>
                        </>
                    )}

                    <label className="flex flex-col gap-2 my-4">
                        Download URL (for digital products)
                        <input type="text" name="downloadUrl" onChange={onChangeHandler} value={productInfo.downloadUrl} 
                            placeholder="Secure download link" className="w-full max-w-sm p-2 px-4 outline-none border border-slate-200 rounded" />
                    </label>
                </>
            ) : (
                /* Hidden safe fallback overrides to prevent Prisma model schema constraints from breaking */
                <input type="hidden" name="type" value="DIGITAL_DOWNLOAD" />
            )}

            <div className="flex gap-4 my-4">
                <label className="flex items-center gap-2">
                    <input type="checkbox" name="isAvailable" checked={productInfo.isAvailable} 
                        onChange={onChangeHandler} className="w-4 h-4" />
                    {storeType === "RENTALS" ? "Vacant & Available for Immediate Move-in" : "Available for booking"}
                </label>
            </div>

            <button disabled={loading} className="bg-slate-800 text-white px-6 mt-7 py-2 hover:bg-slate-900 rounded transition disabled:opacity-50">
                {storeType === "RENTALS" ? "Publish Housing Listing" : "Add Product"}
            </button>
        </form>
    )
}