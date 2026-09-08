'use client'

import Image from "next/image"
import React, { useEffect, useState, useCallback } from "react"
import clientLogger from '@/lib/clientLogger'
import toast from "react-hot-toast"
import Loading from "@/components/Loading"
import { uploadToImageKit } from "@/lib/imageKitClientUpload"

const emptyForm = {
  title: "",
  description: "",
  category: "MUSIC_GENRE",
  startsAt: "",
  endsAt: "",
  optionNames: ["", ""],
  optionImages: ["", ""],
  isActive: true,
}

const VOTE_CATEGORIES = [
  "MUSIC_GENRE",
  "MOVIE_GENRE",
  "COMEDY_GENRE",
  "MODELING_CATEGORY",
  "DANCE_GENRE",
  "TV_SHOW_GENRE",
  "PODCAST_CATEGORY",
]

const emptyOptionForm = { name: "", category: "", bio: "", imageUrl: "", isActive: true, pollId: "" }

export default function AdminPolls() {
  const [polls, setPolls] = useState([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [filterStatus, setFilterStatus] = useState("")
  const [expandedPollId, setExpandedPollId] = useState(null)
  const [pollOptions, setPollOptions] = useState({})
  const [loadingOptions, setLoadingOptions] = useState({})
  const [optionForm, setOptionForm] = useState(emptyOptionForm)
  const [editingOptionId, setEditingOptionId] = useState(null)
  const [uploading, setUploading] = useState(false)
  const [validationError, setValidationError] = useState("")

  const fetchPolls = useCallback(async () => {
    setLoading(true)
    try {
      const url = `/api/votes/polls?page=1&limit=20${filterStatus ? `&status=${encodeURIComponent(filterStatus)}` : ""}`
      const res = await fetch(url)
      const text = await res.text()
      let data
      try { data = JSON.parse(text) } catch { data = {} }
      setPolls(data.polls || [])
    } catch (error) {
      clientLogger.error("Polls fetch error:", error)
    } finally {
      setLoading(false)
    }
  }, [filterStatus])

  useEffect(() => { fetchPolls() }, [fetchPolls])

  const formatLocalDatetime = (value) => {
    if (!value) return ""
    const d = new Date(value)
    const pad = (n) => String(n).padStart(2, "0")
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
  }

  const toIsoWithTimezone = (value) => {
    if (!value) return null
    const d = new Date(value)
    const offset = -d.getTimezoneOffset()
    const pad = (n) => String(n).padStart(2, "0")
    const sign = offset >= 0 ? "+" : "-"
    const absOffset = Math.abs(offset)
    const offsetHours = Math.floor(absOffset / 60)
    const offsetMinutes = absOffset % 60
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:00${sign}${pad(offsetHours)}:${pad(offsetMinutes)}`
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setValidationError("")
    const validOptions = form.optionNames.map((n) => n.trim()).filter(Boolean)
    if (!form.title || !form.category || validOptions.length < 2) {
      const message = "Title, category, and at least 2 option names are required"
      setValidationError(message)
      toast.error(message)
      return
    }
    if (!form.startsAt || !form.endsAt) {
      const message = "Start and end times are required"
      setValidationError(message)
      toast.error(message)
      return
    }
    if (new Date(form.startsAt) >= new Date(form.endsAt)) {
      const message = "The end time must be after the start time"
      setValidationError(message)
      toast.error(message)
      return
    }

    setSubmitting(true)
    try {
      const method = editingId ? "PATCH" : "POST"
      const url = `/api/votes/polls`
      const body = editingId
        ? { id: editingId, ...form, optionNames: validOptions }
        : { ...form, optionNames: validOptions, optionImages: form.optionImages }

      const payload = {
        ...body,
        startsAt: toIsoWithTimezone(body.startsAt),
        endsAt: toIsoWithTimezone(body.endsAt),
      }

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed")
      toast.success(editingId ? "Poll updated" : "Poll created")
      setForm(emptyForm)
      setEditingId(null)
      setValidationError("")
      fetchPolls()
    } catch (err) {
      const message = err.message || "Failed to save poll"
      setValidationError(message)
      toast.error(message)
    } finally {
      setSubmitting(false)
    }
  }

  const startEdit = async (poll) => {
    setEditingId(poll.id)
    const formatLocalDatetime = (value) => {
      if (!value) return ""
      const d = new Date(value)
      const pad = (n) => String(n).padStart(2, "0")
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
    }
    setForm({
      title: poll.title,
      description: poll.description || "",
      category: poll.category,
      startsAt: formatLocalDatetime(poll.startsAt),
      endsAt: formatLocalDatetime(poll.endsAt),
      optionNames: poll.options?.map((o) => o.name) || ["", ""],
      optionImages: poll.options?.map((o) => o.imageUrl || "") || ["", ""],
      isActive: poll.isActive,
    })

    if (!poll.options?.length) {
      try {
        const res = await fetch(`/api/votes/polls?id=${poll.id}`)
        const data = await res.json()
        if (data.success && data.data?.options?.length) {
          setForm((f) => ({
            ...f,
            optionNames: data.data.options.map((o) => o.name),
            optionImages: data.data.options.map((o) => o.imageUrl || ""),
          }))
        }
      } catch {}
    }
  }

  const cancelEdit = () => {
    setEditingId(null)
    setForm(emptyForm)
  }

  const deletePoll = async (id) => {
    if (!confirm("Delete this poll? This will also delete its options.")) return
    await toast.promise(
      fetch(`/api/admin/polls/${id}`, { method: "DELETE" }).then((r) => {
        if (!r.ok) return r.json().then((d) => Promise.reject(d.error))
        return r
      }),
      { loading: "Deleting...", success: "Deleted", error: (err) => err || "Failed" }
    )
    fetchPolls()
  }

  const updateStatus = async (id, status) => {
    await toast.promise(
      fetch(`/api/votes/polls`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      }).then((r) => {
        if (!r.ok) return r.json().then((d) => Promise.reject(d.error))
        return r
      }),
      { loading: "Updating...", success: "Updated", error: (err) => err || "Failed" }
    )
    fetchPolls()
  }

  const updateSchedule = async (id) => {
    const startsAt = toIsoWithTimezone(form.startsAt)
    const endsAt = toIsoWithTimezone(form.endsAt)
    await toast.promise(
      fetch(`/api/votes/polls`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, startsAt, endsAt }),
      }).then((r) => {
        if (!r.ok) return r.json().then((d) => Promise.reject(d.error))
        return r
      }),
      { loading: "Saving schedule...", success: "Schedule saved", error: (err) => err || "Failed" }
    )
    fetchPolls()
  }

  const addOptionField = () => {
    setForm((f) => ({ ...f, optionNames: [...f.optionNames, ""], optionImages: [...f.optionImages, ""] }))
  }

  const updateOptionField = (index, value) => {
    setForm((f) => ({
      ...f,
      optionNames: f.optionNames.map((v, i) => (i === index ? value : v)),
    }))
  }

  const removeOptionField = (index) => {
    setForm((f) => ({
      ...f,
      optionNames: f.optionNames.filter((_, i) => i !== index),
      optionImages: f.optionImages.filter((_, i) => i !== index),
    }))
  }

  const togglePollExpand = async (pollId) => {
    if (expandedPollId === pollId) {
      setExpandedPollId(null)
      return
    }
    setExpandedPollId(pollId)
    setEditingOptionId(null)
    setOptionForm(emptyOptionForm)
    if (!pollOptions[pollId]) {
      await loadPollOptions(pollId)
    }
  }

  const loadPollOptions = async (pollId) => {
    setLoadingOptions((prev) => ({ ...prev, [pollId]: true }))
    try {
      const res = await fetch(`/api/admin/vote-options?pollId=${pollId}`)
      const data = await res.json()
      if (res.ok) {
        setPollOptions((prev) => ({ ...prev, [pollId]: data.options || [] }))
      }
    } catch (error) {
      clientLogger.error("Poll options fetch error:", error)
    } finally {
      setLoadingOptions((prev) => ({ ...prev, [pollId]: false }))
    }
  }

  const handleOptionSubmit = async (e, pollId) => {
    e.preventDefault()
    if (!optionForm.name || !optionForm.category) {
      toast.error("Name and category are required")
      return
    }

    try {
      const url = editingOptionId ? `/api/admin/vote-options/${editingOptionId}` : "/api/admin/vote-options"
      const method = editingOptionId ? "PATCH" : "POST"
      const body = editingOptionId ? optionForm : { ...optionForm, pollId }

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed")
      toast.success(editingOptionId ? "Option updated" : "Option created")
      setOptionForm(emptyOptionForm)
      setEditingOptionId(null)
      await loadPollOptions(pollId)
    } catch (err) {
      toast.error(err.message || "Failed")
    }
  }

  const startEditOption = (opt) => {
    setEditingOptionId(opt.id)
    setOptionForm({
      name: opt.name,
      category: opt.category,
      bio: opt.bio || "",
      imageUrl: opt.imageUrl || "",
      isActive: opt.isActive,
    })
  }

  const cancelEditOption = () => {
    setEditingOptionId(null)
    setOptionForm(emptyOptionForm)
  }

  const archiveOption = async (optionId, pollId, currentlyArchived) => {
    await toast.promise(
      fetch(`/api/admin/vote-options/${optionId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isArchived: !currentlyArchived, isActive: currentlyArchived ? true : false }),
      }).then((r) => { if (!r.ok) return r.json().then((d) => Promise.reject(d.error)); return r }),
      {
        loading: !currentlyArchived ? "Archiving..." : "Restoring...",
        success: !currentlyArchived ? "Archived" : "Restored",
        error: (err) => err || "Failed",
      }
    )
    await loadPollOptions(pollId)
  }

  const deleteOption = async (optionId, pollId, voteCount) => {
    if (voteCount > 0) {
      toast.error("Archive instead — votes have already been cast.")
      return
    }
    await toast.promise(
      fetch(`/api/admin/vote-options/${optionId}`, { method: "DELETE" }).then((r) => {
        if (!r.ok) return r.json().then((d) => Promise.reject(d.error))
        return r
      }),
      { loading: "Deleting...", success: "Deleted", error: (err) => err || "Failed" }
    )
    await loadPollOptions(pollId)
  }

  const handleOptionUpload = async (file, pollId) => {
    if (!file) return
    setUploading(true)
    try {
      const data = await uploadToImageKit(file, '/vote-options')
      setOptionForm({ ...optionForm, imageUrl: data.url })
      toast.success("Image uploaded")
    } catch (err) {
      toast.error(err.message || "Upload failed")
    } finally {
      setUploading(false)
    }
  }

  const getPollState = (poll) => {
    const now = new Date()
    const startsAt = poll.startsAt ? new Date(poll.startsAt) : null
    const endsAt = poll.endsAt ? new Date(poll.endsAt) : null

    if (poll.status === "DRAFT") return { label: "Draft", color: "bg-gray-100 text-gray-600" }
    if (poll.status === "CLOSED") return { label: "Closed", color: "bg-red-100 text-red-600" }
    if (startsAt && now < startsAt) return { label: "Scheduled", color: "bg-blue-100 text-blue-600" }
    if (endsAt && now > endsAt) return { label: "Ended", color: "bg-red-100 text-red-600" }
    return { label: "Open", color: "bg-green-100 text-green-600" }
  }

  return (
    <div className="text-slate-500 mb-28">
      <h1 className="text-2xl">
        Manage <span className="text-slate-800 font-medium">Polls</span>
      </h1>

      {/* Create / Edit Form */}
      <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-lg shadow-sm p-6 mt-6 max-w-3xl space-y-4">
        <h2 className="font-semibold text-slate-700">{editingId ? "Edit Poll" : "New Poll"}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-600 mb-1">Title *</label>
            <input
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g. Best Dancer 2026"
              className="w-full border border-slate-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-green-500"
              maxLength={120}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-600 mb-1">Category *</label>
            <select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="w-full border border-slate-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-green-500"
            >
              {VOTE_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c.replace(/_/g, " ")}</option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-600 mb-1">Description</label>
          <textarea
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder="Short description for voters..."
            className="w-full border border-slate-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-green-500"
            rows={2}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-600 mb-1">Starts At *</label>
            <input
              type="datetime-local"
              value={form.startsAt}
              onChange={(e) => setForm({ ...form, startsAt: e.target.value })}
              required
              className="w-full border border-slate-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-green-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-600 mb-1">Ends At *</label>
            <input
              type="datetime-local"
              value={form.endsAt}
              onChange={(e) => setForm({ ...form, endsAt: e.target.value })}
              required
              className="w-full border border-slate-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-green-500"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-600 mb-1">Options *</label>
          <div className="space-y-2">
            {form.optionNames.map((name, idx) => (
              <div key={idx} className="flex gap-2 items-center">
                <input
                  value={name}
                  onChange={(e) => updateOptionField(idx, e.target.value)}
                  placeholder={`Option ${idx + 1}`}
                  required={idx < 2}
                  className="flex-1 border border-slate-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-green-500"
                />
                <label className="cursor-pointer px-3 py-2 bg-slate-100 text-slate-700 rounded-md hover:bg-slate-200 transition text-xs whitespace-nowrap">
                  {form.optionImages[idx] ? "Change Image" : "Upload Image"}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0]
                      if (!file) return
                      try {
                        const data = await uploadToImageKit(file, '/vote-options')
                        setForm((f) => {
                          const next = [...f.optionImages]
                          next[idx] = data.url
                          return { ...f, optionImages: next }
                        })
                        toast.success("Image uploaded")
                      } catch (err) {
                        toast.error(err.message || "Upload failed")
                      }
                    }}
                  />
                </label>
                {form.optionImages[idx] && (
                  <Image src={form.optionImages[idx]} alt="" width={40} height={40} className="h-10 w-10 rounded object-cover" />
                )}
                {form.optionNames.length > 2 && (
                  <button
                    type="button"
                    onClick={() => {
                      removeOptionField(idx)
                      setForm((f) => ({
                        ...f,
                        optionImages: f.optionImages.filter((_, i) => i !== idx),
                      }))
                    }}
                    className="px-3 py-2 bg-red-50 text-red-600 rounded-md hover:bg-red-100 transition"
                  >
                    Remove
                  </button>
                )}
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={addOptionField}
            className="mt-2 text-sm px-3 py-1.5 bg-slate-100 text-slate-700 rounded hover:bg-slate-200 transition"
          >
            + Add Option
          </button>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 transition disabled:opacity-50"
          >
            {submitting ? "Saving..." : editingId ? "Update Poll" : "Create Poll"}
          </button>
          {editingId && (
            <>
              <button type="button" onClick={cancelEdit} className="px-5 py-2 border border-slate-300 rounded-md hover:bg-slate-50">
                Cancel
              </button>
              <button
                type="button"
                onClick={() => updateSchedule(editingId)}
                className="px-5 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition"
              >
                Save Schedule Only
              </button>
            </>
          )}
        </div>
        {validationError && (
          <p role="alert" className="text-sm text-red-600" aria-live="polite">
            {validationError}
          </p>
        )}
      </form>

      {/* Filter + Actions */}
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <label className="text-sm font-medium text-slate-600">Status filter:</label>
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="border border-slate-300 rounded-md px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
        >
          <option value="">All</option>
          <option value="DRAFT">Draft</option>
          <option value="OPEN">Open</option>
          <option value="CLOSED">Closed</option>
        </select>
        <span className="text-sm text-slate-400">{polls.length} poll(s)</span>
      </div>

      {/* Polls table */}
      {loading ? (
        <Loading />
      ) : polls.length === 0 ? (
        <div className="flex items-center justify-center h-60">
          <p className="text-3xl text-slate-400 font-medium">No polls found</p>
        </div>
      ) : (
        <div className="overflow-x-auto mt-4">
          <table className="w-full border-collapse">
            <thead>
              <tr className="bg-slate-50 text-left text-sm text-slate-500">
                <th className="p-3 border-b border-slate-200">Title</th>
                <th className="p-3 border-b border-slate-200">Category</th>
                <th className="p-3 border-b border-slate-200">Status</th>
                <th className="p-3 border-b border-slate-200">Starts At</th>
                <th className="p-3 border-b border-slate-200">Ends At</th>
                <th className="p-3 border-b border-slate-200 text-center">Active</th>
                <th className="p-3 border-b border-slate-200 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {polls.map((poll) => {
                const state = getPollState(poll)
                const isExpanded = expandedPollId === poll.id
                const options = pollOptions[poll.id] || []
                return (
                  <React.Fragment key={poll.id}>
                    <tr className="hover:bg-slate-50">
                      <td className="p-3 border-b border-slate-100">
                        <div className="font-medium text-slate-800">{poll.title}</div>
                        {poll.description && <div className="text-xs text-slate-400 max-w-xs truncate">{poll.description}</div>}
                      </td>
                      <td className="p-3 border-b border-slate-100 text-sm">{poll.category.replace(/_/g, " ")}</td>
                      <td className="p-3 border-b border-slate-100 text-center">
                        <span className={`inline-block px-2 py-0.5 rounded text-xs ${state.color}`}>{state.label}</span>
                      </td>
                      <td className="p-3 border-b border-slate-100 text-sm">
                        {poll.startsAt ? new Date(poll.startsAt).toLocaleString() : "-"}
                      </td>
                      <td className="p-3 border-b border-slate-100 text-sm">
                        {poll.endsAt ? new Date(poll.endsAt).toLocaleString() : "-"}
                      </td>
                      <td className="p-3 border-b border-slate-100 text-center">
                        <span className={`inline-block px-2 py-0.5 rounded text-xs ${poll.isActive ? "bg-green-100 text-green-700" : "bg-slate-100 text-slate-500"}`}>
                          {poll.isActive ? "Yes" : "No"}
                        </span>
                      </td>
                      <td className="p-3 border-b border-slate-100 text-right">
                        <div className="flex justify-end gap-2 flex-wrap">
                          <button
                            onClick={() => startEdit(poll)}
                            className="text-xs px-3 py-1.5 bg-slate-100 text-slate-700 rounded hover:bg-slate-200 transition"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => togglePollExpand(poll.id)}
                            className="text-xs px-3 py-1.5 bg-slate-100 text-slate-700 rounded hover:bg-slate-200 transition"
                          >
                            {isExpanded ? "Hide Options" : "Options"}
                          </button>
                          {poll.status !== "OPEN" && (
                            <button
                              onClick={() => updateStatus(poll.id, "OPEN")}
                              className="text-xs px-3 py-1.5 bg-green-50 text-green-700 rounded hover:bg-green-100 transition"
                            >
                              Open
                            </button>
                          )}
                          {poll.status !== "CLOSED" && (
                            <button
                              onClick={() => updateStatus(poll.id, "CLOSED")}
                              className="text-xs px-3 py-1.5 bg-yellow-50 text-yellow-700 rounded hover:bg-yellow-100 transition"
                            >
                              Close
                            </button>
                          )}
                          <button
                            onClick={() => deletePoll(poll.id)}
                            className="text-xs px-3 py-1.5 bg-red-50 text-red-600 rounded hover:bg-red-100 transition"
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                    {isExpanded && (
                      <tr>
                        <td colSpan={7} className="p-0 border-b border-slate-200">
                          <div className="bg-slate-50 p-6">
                            <div className="flex items-center justify-between mb-4">
                              <h3 className="font-semibold text-slate-700">Options for {poll.title}</h3>
                              <button
                                onClick={() => { setEditingOptionId(null); setOptionForm(emptyOptionForm) }}
                                className="text-xs px-3 py-1.5 bg-green-600 text-white rounded hover:bg-green-700 transition"
                              >
                                + Add Option
                              </button>
                            </div>

                            {editingOptionId === null && (
                              <form onSubmit={(e) => handleOptionSubmit(e, poll.id)} className="bg-white border border-slate-200 rounded-lg p-4 mb-4 space-y-3">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                  <div>
                                    <label className="block text-xs font-medium text-slate-600 mb-1">Option Name *</label>
                                    <input
                                      value={optionForm.name}
                                      onChange={(e) => setOptionForm({ ...optionForm, name: e.target.value })}
                                      placeholder="e.g. Afrobeats"
                                      className="w-full border border-slate-300 rounded-md px-3 py-2 text-sm"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-xs font-medium text-slate-600 mb-1">Category *</label>
                                    <select
                                      value={optionForm.category}
                                      onChange={(e) => setOptionForm({ ...optionForm, category: e.target.value })}
                                      className="w-full border border-slate-300 rounded-md px-3 py-2 text-sm"
                                    >
                                      <option value="">-- Pick category --</option>
                                      {VOTE_CATEGORIES.map((c) => (
                                        <option key={c} value={c}>{c.replace(/_/g, " ")}</option>
                                      ))}
                                    </select>
                                  </div>
                                  <div>
                                    <label className="block text-xs font-medium text-slate-600 mb-1">Bio</label>
                                    <input
                                      value={optionForm.bio}
                                      onChange={(e) => setOptionForm({ ...optionForm, bio: e.target.value })}
                                      placeholder="Short description"
                                      className="w-full border border-slate-300 rounded-md px-3 py-2 text-sm"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-xs font-medium text-slate-600 mb-1">Image</label>
                                    <input
                                      type="file"
                                      accept="image/*"
                                      onChange={(e) => handleOptionUpload(e.target.files?.[0], poll.id)}
                                      className="w-full border border-slate-300 rounded-md px-3 py-2 text-sm"
                                    />
                                    {optionForm.imageUrl && (
                                      <div className="mt-2">
                                        <Image src={optionForm.imageUrl} alt="Preview" width={80} height={80} className="h-20 w-20 rounded object-cover" />
                                        <p className="text-xs text-green-600 mt-1">Image selected</p>
                                      </div>
                                    )}
                                  </div>
                                </div>
                                <div className="flex gap-2">
                                  <button type="submit" className="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 transition text-sm">
                                    {editingOptionId ? "Update Option" : "Add Option"}
                                  </button>
                                  {editingOptionId && (
                                    <button type="button" onClick={cancelEditOption} className="px-4 py-2 border border-slate-300 rounded-md hover:bg-slate-50 text-sm">
                                      Cancel
                                    </button>
                                  )}
                                </div>
                              </form>
                            )}

                            {loadingOptions[poll.id] ? (
                              <Loading />
                            ) : options.length === 0 ? (
                              <p className="text-sm text-slate-400">No options yet. Add your first option above.</p>
                            ) : (
                              <div className="overflow-x-auto">
                                <table className="w-full border-collapse">
                                  <thead>
                                    <tr className="bg-white text-left text-xs text-slate-500">
                                      <th className="p-2 border-b border-slate-200">Image</th>
                                      <th className="p-2 border-b border-slate-200">Name</th>
                                      <th className="p-2 border-b border-slate-200">Category</th>
                                      <th className="p-2 border-b border-slate-200 text-right">Votes</th>
                                      <th className="p-2 border-b border-slate-200 text-right">Revenue</th>
                                      <th className="p-2 border-b border-slate-200 text-center">Active</th>
                                      <th className="p-2 border-b border-slate-200 text-right">Actions</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {options.map((opt) => (
                                      <tr key={opt.id} className="hover:bg-white">
                                        <td className="p-2 border-b border-slate-100">
                                          {opt.imageUrl ? (
                                            <Image src={opt.imageUrl} alt={opt.name} width={64} height={64} className="h-16 w-16 rounded object-cover" />
                                          ) : (
                                            <div className="h-16 w-16 rounded bg-slate-100 flex items-center justify-center text-xs text-slate-400">No image</div>
                                          )}
                                        </td>
                                        <td className="p-2 border-b border-slate-100 text-sm">{opt.name}</td>
                                        <td className="p-2 border-b border-slate-100 text-sm">{opt.category.replace(/_/g, " ")}</td>
                                        <td className="p-2 border-b border-slate-100 text-right font-mono text-sm">{opt.voteCount.toLocaleString()}</td>
                                        <td className="p-2 border-b border-slate-100 text-right font-mono text-sm">
                                          KES {(Number(opt.totalRevenue || 0) / 100).toLocaleString()}
                                        </td>
                                        <td className="p-2 border-b border-slate-100 text-center">
                                          <span className={`inline-block px-2 py-0.5 rounded text-xs ${opt.isActive ? "bg-green-100 text-green-700" : "bg-slate-100 text-slate-500"}`}>
                                            {opt.isActive ? "Yes" : "No"}
                                          </span>
                                        </td>
                                        <td className="p-2 border-b border-slate-100 text-right">
                                          <div className="flex justify-end gap-2">
                                            <button
                                              onClick={() => startEditOption(opt)}
                                              className="text-xs px-2 py-1 bg-slate-100 text-slate-700 rounded hover:bg-slate-200 transition"
                                            >
                                              Edit
                                            </button>
                                            <button
                                              onClick={() => archiveOption(opt.id, poll.id, opt.isArchived)}
                                              className={`text-xs px-2 py-1 rounded transition ${opt.isArchived ? "bg-green-50 text-green-700" : "bg-yellow-50 text-yellow-700"}`}
                                            >
                                              {opt.isArchived ? "Restore" : "Archive"}
                                            </button>
                                            <button
                                              onClick={() => deleteOption(opt.id, poll.id, opt.voteCount)}
                                              disabled={opt.voteCount > 0}
                                              className="text-xs px-2 py-1 bg-red-50 text-red-600 rounded hover:bg-red-100 transition disabled:opacity-40"
                                            >
                                              Delete
                                            </button>
                                          </div>
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
