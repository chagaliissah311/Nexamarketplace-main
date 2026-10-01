'use client';

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Send } from "lucide-react";
import { useFundraisingPreferences } from "./FundraisingPreferences";

export default function CampaignUpdateForm({ slug }) {
  const { t } = useFundraisingPreferences();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [published, setPublished] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    try {
      const response = await fetch(`/api/fundraising/campaigns/${encodeURIComponent(slug)}/updates`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(values),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to publish campaign update");
      form.reset();
      setPublished(true);
      router.refresh();
    } catch (caught) {
      setError(caught.message);
    } finally {
      setBusy(false);
    }
  }

  return <form onSubmit={submit} className="mt-4 space-y-3 border-t border-slate-200 pt-4">
    <label className="block text-sm font-medium">{t("updateTitle")}<input name="title" required minLength={3} maxLength={120} className="mt-1 min-h-10 w-full rounded border border-slate-300 px-3" /></label>
    <label className="block text-sm font-medium">{t("updateMessage")}<textarea name="body" required minLength={10} maxLength={5000} rows={4} className="mt-1 w-full rounded border border-slate-300 p-3" /></label>
    {error && <p role="alert" className="text-sm text-rose-800">{error}</p>}
    {published && <p role="status" className="text-sm text-emerald-800">{t("updatePublished")}</p>}
    <button disabled={busy} className="inline-flex min-h-10 items-center gap-2 rounded bg-emerald-800 px-4 text-sm font-semibold text-white disabled:opacity-50"><Send size={15} aria-hidden="true" />{busy ? t("publishing") : t("sendCampaignUpdate")}</button>
  </form>;
}