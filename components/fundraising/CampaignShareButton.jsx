'use client';

import { useState } from "react";
import { Check, Share2 } from "lucide-react";
import { useFundraisingPreferences } from "./FundraisingPreferences";

export default function CampaignShareButton({ title, url }) {
  const { t } = useFundraisingPreferences();
  const [copied, setCopied] = useState(false);

  async function shareCampaign() {
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
        return;
      } catch (error) {
        if (error.name === "AbortError") return;
      }
    }

    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      window.prompt(t("copyLink"), url);
    }
  }

  const shareText = `${title}\n${url}`;

  return (
    <div className="flex flex-wrap items-center gap-2" aria-label={t("shareCampaign")}>
      <a href={`https://wa.me/?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noreferrer" aria-label={`${t("shareOn")} WhatsApp`} title={`${t("shareOn")} WhatsApp`} className="inline-flex min-h-10 items-center rounded border border-emerald-300 bg-white px-3 text-sm font-semibold text-emerald-900 hover:bg-emerald-50">WhatsApp</a>
      <a href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(title)}&url=${encodeURIComponent(url)}`} target="_blank" rel="noreferrer" aria-label={`${t("shareOn")} X`} title={`${t("shareOn")} X`} className="inline-flex min-h-10 items-center rounded border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 hover:bg-slate-50">X</a>
      <a href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`} target="_blank" rel="noreferrer" aria-label={`${t("shareOn")} Facebook`} title={`${t("shareOn")} Facebook`} className="inline-flex min-h-10 items-center rounded border border-blue-300 bg-white px-3 text-sm font-semibold text-blue-900 hover:bg-blue-50">{t("facebook")}</a>
      <button type="button" onClick={shareCampaign} className="inline-flex min-h-10 items-center justify-center gap-2 rounded border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 hover:bg-slate-50" aria-label={copied ? t("copied") : t("copyLink")}>
        {copied ? <Check size={17} aria-hidden="true" /> : <Share2 size={17} aria-hidden="true" />}
        <span>{copied ? t("copied") : t("copyLink")}</span>
      </button>
    </div>
  );
}