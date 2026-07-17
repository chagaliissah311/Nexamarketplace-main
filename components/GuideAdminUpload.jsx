'use client'

import { useEffect, useState } from "react";
import { useUser } from "@clerk/nextjs";
import { toast } from "react-hot-toast";

export default function GuideAdminUpload({ slug, initialUrl }) {
  const { isLoaded, user } = useUser();
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [currentUrl, setCurrentUrl] = useState(initialUrl);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");

  useEffect(() => {
    setCurrentUrl(initialUrl);
  }, [initialUrl]);

  if (!isLoaded) return null;
  const isAdmin = user?.publicMetadata?.role === "ADMIN";
  if (!isAdmin) return null;

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!selectedFile) {
      toast.error("Please select a PDF to upload.");
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("slug", slug);
      formData.append("guidePdf", selectedFile);
      if (title) formData.append("title", title);
      if (content) formData.append("content", content);

      const response = await fetch("/api/admin/guides", {
        method: "POST",
        body: formData,
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Upload failed");
      }

      setCurrentUrl(data.guide?.url || currentUrl);
      toast.success("Guide PDF uploaded successfully.");
      setSelectedFile(null);
    } catch (error) {
      toast.error(error.message || "Failed to upload guide PDF.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="mt-10 rounded-3xl border border-slate-200 bg-slate-50 p-6 shadow-sm">
      <h2 className="text-xl font-semibold text-slate-900 mb-4">Admin guide upload</h2>
      <p className="text-sm text-slate-600 mb-4">
        Upload or replace the PDF guide for this page. Once uploaded, the new guide will be available to all visitors.
      </p>

      {currentUrl ? (
        <p className="text-sm text-slate-700 mb-3">
          Current guide PDF: <a href={currentUrl} target="_blank" rel="noreferrer" className="text-indigo-600 hover:underline">Open guide</a>
        </p>
      ) : (
        <p className="text-sm text-slate-700 mb-3">No guide PDF has been uploaded yet.</p>
      )}

      <form onSubmit={handleSubmit} className="grid gap-4">
        <label className="flex flex-col gap-2 text-sm text-slate-700">
          Title (optional)
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Optional guide title"
            className="w-full rounded-lg border border-slate-300 bg-white px-4 py-2 outline-none focus:border-slate-500"
          />
        </label>

        <label className="flex flex-col gap-2 text-sm text-slate-700">
          Notes / summary (optional)
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Optional guide summary or update notes"
            className="w-full rounded-lg border border-slate-300 bg-white px-4 py-2 outline-none focus:border-slate-500 resize-none"
            rows={3}
          />
        </label>

        <label className="flex flex-col gap-2 text-sm text-slate-700">
          Upload PDF
          <input
            type="file"
            accept="application/pdf"
            onChange={(event) => setSelectedFile(event.target.files?.[0] || null)}
            className="w-full text-sm text-slate-600"
          />
        </label>

        <button
          type="submit"
          disabled={uploading}
          className="inline-flex items-center justify-center rounded-full bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {uploading ? "Uploading..." : "Upload guide PDF"}
        </button>
      </form>
    </div>
  );
}
