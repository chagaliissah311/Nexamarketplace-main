'use client'
import { assets, categories } from "@/assets/assets"
import Image from "next/image"
import { useEffect, useState } from "react"
import { toast } from "react-hot-toast"
import clientLogger from '@/lib/clientLogger'

export default function AdminAddProduct() {
    const entertainmentTypes = ["DIGITAL_DOWNLOAD", "LIVE_STREAM_EVENT", "IN_PERSON_SESSION", "SUBSCRIPTION"];
    
    
    const [images, setImages] = useState({ 1: null, 2: null, 3: null, 4: null })
    const [videos, setVideos] = useState({ 1: null, 2: null })
    const [stores, setStores] = useState([])
    const [selectedStoreId, setSelectedStoreId] = useState("")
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

    useEffect(() => {
        const fetchStores = async () => {
            try {
                const res = await fetch("/api/admin/stores")
                const data = await res.json()
                if (res.ok) {
                    setStores(data.stores || [])
                }
            } catch (error) {
                clientLogger.error("Failed to fetch stores:", error)
            }
        }
        fetchStores()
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
            // Validate required fields
            if (!productInfo.name?.trim()) {
                toast.error("Product name is required")
                setLoading(false)
                return
            }
            if (!productInfo.description?.trim()) {
                toast.error("Product description is required")
                setLoading(false)
                return
            }
            if (!productInfo.category) {
                toast.error("Category is required")
                setLoading(false)
                return
            }
            if (productInfo.price <= 0) {
                toast.error("Price must be greater than 0")
                setLoading(false)
                return
            }


            const formData = new FormData()
            formData.append("name", productInfo.name)
            formData.append("description", productInfo.description)
            formData.append("mrp", productInfo.mrp)
            formData.append("price", productInfo.price)
            formData.append("category", productInfo.category)
            formData.append("subCategory", productInfo.subCategory)
            formData.append("type", productInfo.type)
            formData.append("isAvailable", String(productInfo.isAvailable))
            if (selectedStoreId) {
                formData.append("storeId", selectedStoreId)
            }
           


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

             const res = await fetch("/api/admin/products", {
                  method: "POST",
                  body: formData
              })

            let data = null
            try {
                const text = await res.text()
                data = text ? JSON.parse(text) : null
            } catch {
                data = null
            }

            if (res.ok) {
                toast.success("Product added successfully!")
                setProductInfo({
                    name: "", description: "", mrp: 0, price: 0, category: "", subCategory: "", type: "DIGITAL_DOWNLOAD",
                    isAvailable: true, eventDate: "", eventVenue: "", maxCapacity: "", downloadUrl: "", ticketTierName: "Standard Admission", ticketTierPrice: "", ticketTierCapacity: "", allowWaitlist: true, allowCancellation: true, cancellationPolicy: "Refunds available up to 24 hours before the event.", refundPolicy: "Tickets are refundable before the event starts if canceled within 24 hours.", reminderEnabled: true, calendarIntegration: true
                })
                
                setImages({ 1: null, 2: null, 3: null, 4: null })
                setVideos({ 1: null, 2: null })
            } else {
                toast.error(data.error || "Failed to add product")
            }
        } catch (error) {
            clientLogger.error("Form submission error:", error)
            toast.error("Something went wrong")
        } finally {
            setLoading(false)
        }
    }

    return (
        <form onSubmit={onSubmitHandler} className="text-slate-500 mb-28">
            <h1 className="text-2xl">Add New <span className="text-slate-800 font-medium">Product</span></h1>
            
            <p className="mt-7">Product Images</p>
            <div className="flex gap-3 mt-4 flex-wrap">
                {Object.keys(images).map((key) => (
                    <div key={key} className="relative">
                        <label htmlFor={`admin_upload_images_${key}`}>
                            {images[key] ? (
                                <div className="flex items-center justify-center w-60 h-60 border-2 border-dashed border-slate-300 rounded-lg overflow-hidden">
                                    <Image
                                        unoptimized
                                        width={300}
                                        height={300}
                                        style={{ objectFit: "cover" }}
                                        className="object-center"
                                        src={URL.createObjectURL(images[key])}
                                        alt=""
                                    />
                                </div>
                            ) : (
                                <div className="flex items-center justify-center w-60 h-60 border-2 border-dashed border-slate-300 rounded-lg bg-slate-50 hover:bg-slate-100 transition-colors cursor-pointer">
                                    <Image 
                                        src={assets.upload_area} 
                                        alt="Upload area" 
                                        width={160}
                                        height={160}
                                        className="h-40 w-auto opacity-70"
                                    />
                                    <div className="mt-2 text-xs text-slate-500">Click to upload</div>
                                </div>
                            )}
                        </label>
                        <input 
                            type="file" 
                            accept='image/*' 
                            id={`admin_upload_images_${key}`} 
                            onChange={e => setImages({ ...images, [key]: e.target.files[0] })} 
                            className="hidden"
                        />
                        {images[key] && (
                            <button 
                                type="button"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    setImages({ ...images, [key]: null });
                                }}
                                className="absolute top-0 right-0 -mt-2 -mr-2 flex h-8 w-8 items-center justify-center bg-red-500 text-white text-xs rounded-full hover:bg-red-600 transition-colors z-10"
                            >
                                ×
                            </button>
                        )}
                    </div>
                ))}
            </div>

            <p className="mt-4">Video Previews (Optional)</p>
            <div className="flex gap-3 mt-2 flex-wrap">
                {Object.keys(videos).map((key) => (
                    <div key={key} className="relative">
                        <label htmlFor={`admin_upload_videos_${key}`}>
                            {videos[key] ? (
                                <div className="flex items-center justify-center w-28 h-15 border-2 border-dashed border-slate-300 rounded-lg bg-slate-50">
                                    <span className="text-xs text-slate-600">✓ Video Added</span>
                                </div>
                            ) : (
                                <div className="flex items-center justify-center w-28 h-15 border-2 border-dashed border-slate-300 rounded-lg bg-slate-50 hover:bg-slate-100 transition-colors cursor-pointer flex items-center justify-center">
                                    <span className="text-xs">+ Add Video</span>
                                </div>
                            )}
                        </label>
                        <input 
                            type="file" 
                            accept='video/*' 
                            id={`admin_upload_videos_${key}`} 
                            onChange={e => setVideos({ ...videos, [key]: e.target.files[0] })} 
                            className="hidden"
                        />
                        {videos[key] && (
                            <button 
                                type="button"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    setVideos({ ...videos, [key]: null });
                                }}
                                className="absolute top-0 right-0 -mt-1 -mr-1 flex h-6 w-6 items-center justify-center bg-red-500 text-white text-xs rounded-full hover:bg-red-600 transition-colors z-10"
                            >
                                ×
                            </button>
                        )}
                    </div>
                ))}
            </div>

            <label className="flex flex-col gap-2 my-4">
                Name
                <input type="text" name="name" onChange={onChangeHandler} value={productInfo.name} 
                    placeholder="Enter product name" className="w-full max-w-sm p-2 px-4 outline-none border border-slate-200 rounded" required />
            </label>

            <label className="flex flex-col gap-2 my-4">
                Description
                <textarea name="description" onChange={onChangeHandler} value={productInfo.description} 
                    placeholder="Enter product description" rows={5} className="w-full max-w-sm p-2 px-4 outline-none border border-slate-200 rounded resize-none" required />
            </label>

            <div className="flex gap-5">
                <label className="flex flex-col gap-2">
                    MRP (kshs)
                    <input type="number" name="mrp" onChange={onChangeHandler} value={productInfo.mrp} 
                        placeholder="0" className="w-full max-w-45 p-2 px-4 outline-none border border-slate-200 rounded" />
                </label>
                <label className="flex flex-col gap-2">
                    Offer Price (kshs)
                    <input type="number" name="price" onChange={onChangeHandler} value={productInfo.price} 
                        placeholder="0" className="w-full max-w-45 p-2 px-4 outline-none border border-slate-200 rounded" required />
                </label>
            </div>

            <label className="flex flex-col gap-2 my-4">
                Category
                <select name="category" onChange={onChangeHandler} value={productInfo.category} 
                    className="w-full max-w-sm p-2 px-4 outline-none border border-slate-200 rounded" required>
                    <option value="">Select a category</option>
                    {categories.map((category) => (
                        <option key={category} value={category}>{category.replace(/_/g, ' ')}</option>
                    ))}
                </select>
            </label>

            <label className="flex flex-col gap-2 my-4">
                Store
                <select name="storeId" onChange={(e) => setSelectedStoreId(e.target.value)} value={selectedStoreId}
                    className="w-full max-w-sm p-2 px-4 outline-none border border-slate-200 rounded" required>
                    <option value="">Select a store (optional)</option>
                    {stores.map((store) => (
                        <option key={store.id} value={store.id}>{store.name} (@{store.username})</option>
                    ))}
                </select>
            </label>

           

            <label className="flex flex-col gap-2 my-4">
                Sub-Category (Optional)
                <input type="text" name="subCategory" onChange={onChangeHandler} value={productInfo.subCategory} 
                    placeholder="e.g., Screenwriting, Vocal Coaching" className="w-full max-w-sm p-2 px-4 outline-none border border-slate-200 rounded" />
            </label>

            <label className="flex flex-col gap-2 my-4">
                Service Type
                <select name="type" onChange={onChangeHandler} value={productInfo.type} 
                    className="w-full max-w-sm p-2 px-4 outline-none border border-slate-200 rounded" required>
                    {entertainmentTypes.map((type) => (
                        <option key={type} value={type}>{type.replace(/_/g, ' ')}</option>
                    ))}
                </select>
            </label>

            <div className="flex gap-4 my-4">
                <label className="flex items-center gap-2">
                    <input type="checkbox" name="isAvailable" checked={productInfo.isAvailable} 
                        onChange={onChangeHandler} className="w-4 h-4" />
                    Available for booking
                </label>
            </div>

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

            <button disabled={loading} className="bg-slate-800 text-white px-6 mt-7 py-2 hover:bg-slate-900 rounded transition disabled:opacity-50">
                Add Product
            </button>
        </form>
    )
}
