'use client';

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Send } from "lucide-react";
import { submitCampaignForReviewAction } from "@/app/actions/fundraising";
import { useFundraisingPreferences } from "./FundraisingPreferences";

export default function CampaignSubmissionControl({ campaignId }) {
  const router = useRouter();
  const { t } = useFundraisingPreferences();
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    setBusy(true);
    setError("");
    try {
      await submitCampaignForReviewAction(campaignId);
      setSubmitted(true);
      router.refresh();
    } catch {
      setError(t("campaignSubmitError"));
    } finally {
      setBusy(false);
    }
  }

  return <div className="mt-3 space-y-2">
    {error && <p role="alert" className="text-sm text-rose-800">{error}</p>}
    {submitted && <p role="status" className="text-sm text-emerald-800">{t("campaignSubmitted")}</p>}
    <button type="button" onClick={submit} disabled={busy || submitted} className="inline-flex min-h-10 items-center gap-2 rounded bg-emerald-800 px-4 text-sm font-semibold text-white disabled:opacity-50">
      <Send size={15} aria-hidden="true" />{busy ? t("submittingCampaign") : t("submitCampaign")}
    </button>
  </div>;
}
