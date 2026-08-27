'use client'
import Image from "next/image"
import { useEffect, useState } from "react"
import toast from "react-hot-toast"
import Loading from "@/components/Loading"
import { SaveIcon, UploadIcon } from "lucide-react"
import { uploadToImageKit } from "@/lib/imageKitClientUpload"

export default function StoreEdit() {
  const [store, setStore] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const [form, setForm] = useState({
    name: "",
    description: "",
    email: "",
    contact: "",
    address: "",
    town: "",
    city: "",
    subCounty: "",
    websiteUrl: "",
    bannerImage: "",
    gallery: [],
  })

  const fetchStore = async () => {
    setLoading(true)
    try {
      const res = await fetch("/api/store/profile")
      const data = await res.json()
      if (data.store) {
        setStore(data.store)
        setForm({
          name: data.store.name || "",
          description: data.store.description || "",
          email: data.store.email || "",
          contact: data.store.contact || "",
          address: data.store.address || "",
          town: data.store.town || "",
          city: data.store.city || "",
          subCounty: data.store.subCounty || "",
          websiteUrl: data.store.websiteUrl || "",
          bannerImage: data.store.bannerImage || "",
          gallery: data.store.gallery || [],
        })
      }
    } catch {
      toast.error("Failed to load store profile")
    } finally {
      setLoading(false)
    }
  }

  const saveProfile = async (e) => {
    e.preventDefault()
    setSaving(true)
    try {
      const res = await fetch("/api/store/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      })
      if (res.ok) {
        toast.success("Store profile updated")
        fetchStore()
      } else {
        const data = await res.json()
        toast.error(data.error || "Failed to update")
      }
    } catch {
      toast.error("Network error")
    } finally {
      setSaving(false)
    }
  }

  const uploadImage = async (file, key) => {
    if (!file) return
    try {
      if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type) || file.size > 10 * 1024 * 1024) throw new Error('Select an image no larger than 10 MB')
      const uploaded = await uploadToImageKit(file, '/stores/banners')
      const res = await fetch("/api/store/profile", {
        method: "PATCH",
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [key]: uploaded.url }),
      })
      const data = await res.json()
      if (res.ok && data.store) {
        setForm((prev) => ({ ...prev, [key]: data.store[key] || prev[key] }))
        setStore(data.store)
        toast.success("Image uploaded")
      } else {
        toast.error("Upload failed")
      }
    } catch (error) {
      toast.error(error.message || "Upload error")
    }
  }

  const uploadGalleryImages = async (files) => {
    if (!files?.length) return
    try {
      const selected = Array.from(files).slice(0, 8)
      for (const file of selected) {
        if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type) || file.size > 10 * 1024 * 1024) throw new Error('Gallery images must be no larger than 10 MB')
      }
      const uploaded = await Promise.all(selected.map((file) => uploadToImageKit(file, '/stores/gallery')))
      const res = await fetch("/api/store/profile", {
        method: "PATCH",
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gallery: uploaded.map((item) => item.url) }),
      })
      const data = await res.json()
      if (res.ok && data.store) {
        setForm((prev) => ({ ...prev, gallery: data.store.gallery || prev.gallery }))
        setStore(data.store)
        toast.success("Gallery updated")
      } else {
        toast.error("Gallery upload failed")
      }
    } catch (error) {
      toast.error(error.message || "Gallery upload error")
    }
  }

  useEffect(() => {
    fetchStore()
  }, [])

  if (loading) return <Loading />

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <h1 className="text-2xl font-semibold text-slate-800 mb-6">Store Customization</h1>
      {!store ? (
        <div className="bg-white rounded-lg p-6 text-center border border-dashed">
          <p className="text-gray-500">No store profile found. Create a store first.</p>
        </div>
      ) : (
        <form onSubmit={saveProfile} className="space-y-6 bg-white rounded-lg border border-slate-200 p-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-gray-500 mb-1">Store Name</label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
                className="w-full border border-slate-200 rounded px-3 py-2 text-sm outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">Email</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full border border-slate-200 rounded px-3 py-2 text-sm outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-gray-500 mb-1">Description</label>
            <textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              rows={3}
              className="w-full border border-slate-200 rounded px-3 py-2 text-sm outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs text-gray-500 mb-1">Contact Phone</label>
              <input
                type="text"
                value={form.contact}
                onChange={(e) => setForm({ ...form, contact: e.target.value })}
                className="w-full border border-slate-200 rounded px-3 py-2 text-sm outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">Town</label>
              <input
                type="text"
                value={form.town}
                onChange={(e) => setForm({ ...form, town: e.target.value })}
                className="w-full border border-slate-200 rounded px-3 py-2 text-sm outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">City</label>
              <input
                type="text"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="w-full border border-slate-200 rounded px-3 py-2 text-sm outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-gray-500 mb-1">Subcounty</label>
              <input
                type="text"
                value={form.subCounty}
                onChange={(e) => setForm({ ...form, subCounty: e.target.value })}
                className="w-full border border-slate-200 rounded px-3 py-2 text-sm outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">Website</label>
              <input
                type="url"
                value={form.websiteUrl}
                onChange={(e) => setForm({ ...form, websiteUrl: e.target.value })}
                className="w-full border border-slate-200 rounded px-3 py-2 text-sm outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-gray-500 mb-2">Logo</label>
            <div className="flex items-center gap-4">
              {form.logo && (
                <Image src={form.logo} alt="Logo" width={64} height={64} className="w-16 h-16 object-cover rounded border border-slate-200" />
              )}
              <label className="px-3 py-2 bg-slate-100 text-slate-700 rounded text-xs cursor-pointer hover:bg-slate-200 flex items-center gap-2">
                <UploadIcon size={14} />
                Upload Logo
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => uploadImage(e.target.files?.[0], "logo")}
                />
              </label>
            </div>
          </div>

          <div>
            <label className="block text-xs text-gray-500 mb-2">Banner Image</label>
            {form.bannerImage && (
              <Image src={form.bannerImage} alt="Banner" width={1200} height={320} className="w-full max-h-48 object-cover rounded border border-slate-200 mb-2" />
            )}
            <label className="px-3 py-2 bg-slate-100 text-slate-700 rounded text-xs cursor-pointer hover:bg-slate-200 flex items-center gap-2 inline-flex">
              <UploadIcon size={14} />
              Upload Banner
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => uploadImage(e.target.files?.[0], "bannerImage")}
              />
            </label>
          </div>

          <div>
            <label className="block text-xs text-gray-500 mb-2">Gallery</label>
            {form.gallery?.length > 0 && (
              <div className="grid grid-cols-4 gap-2 mb-2">
                {form.gallery.map((url, i) => (
                  <Image key={i} src={url} alt={`Gallery ${i}`} width={160} height={80} className="w-full h-20 object-cover rounded border border-slate-200" />
                ))}
              </div>
            )}
            <label className="px-3 py-2 bg-slate-100 text-slate-700 rounded text-xs cursor-pointer hover:bg-slate-200 flex items-center gap-2 inline-flex">
              <UploadIcon size={14} />
              Upload Gallery Images
              <input
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => uploadGalleryImages(e.target.files)}
              />
            </label>
          </div>

          <div className="pt-4 border-t border-slate-100">
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 bg-slate-800 hover:bg-slate-900 text-white rounded text-sm disabled:opacity-50 flex items-center gap-2"
            >
              <SaveIcon size={14} />
              {saving ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
