import Link from "next/link";
import { auth } from "@clerk/nextjs/server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { listOwnerCampaigns } from "@/modules/fundraising";
import { getFundraisingMessages } from "@/lib/fundraisingMessages";
import TrustActionForm from "@/components/fundraising/TrustActionForm";
import CampaignUpdateForm from "@/components/fundraising/CampaignUpdateForm";
import CampaignSubmissionControl from "@/components/fundraising/CampaignSubmissionControl";
import BeneficiaryPhotoEditor from "@/components/fundraising/BeneficiaryPhotoEditor";

export const dynamic = "force-dynamic";

export default async function FundraisingManagePage() {
  const locale = (await cookies()).get("fundraising_locale")?.value === "sw" ? "sw" : "en";
  const messages = getFundraisingMessages(locale);
  const { userId } = await auth();
  if (!userId) redirect("/sign-in?redirect_url=%2Ffundraising%2Fmanage");
  const campaigns = await listOwnerCampaigns(userId);
  const numberLocale = locale === "sw" ? "sw-KE" : "en-KE";

  return <main className="min-h-screen bg-[#f7f8f4] px-4 py-8 text-slate-900">
    <div className="mx-auto max-w-4xl space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div><p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-800">{messages.fundraising}</p><h1 className="mt-1 text-3xl font-bold">{messages.myCampaigns}</h1></div>
        <Link className="text-sm font-semibold text-emerald-800 underline" href="/fundraising/kyc">{messages.creatorVerification}</Link>
      </header>
      {campaigns.length === 0 && <p className="border-y border-slate-200 py-10 text-center text-slate-600">{messages.noCampaignsYet} <Link href="/fundraising/create" className="font-semibold text-emerald-800 underline">{messages.createCampaign}</Link></p>}
      {campaigns.map((campaign) => <article key={campaign.id} className="rounded-lg border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold">{campaign.title}</h2>
          <span className="rounded border border-slate-300 px-2 py-1 text-xs font-semibold capitalize">{campaign.status.replaceAll("_", " ")}</span>
        </div>
        {campaign.status === "draft" && <CampaignSubmissionControl campaignId={campaign.id} />}
        {["draft", "pending_review"].includes(campaign.status) && <BeneficiaryPhotoEditor campaignId={campaign.id} initialUrl={campaign.beneficiaryPhotoUrl} />}
        {campaign.status === "active" && <>
          <Link className="mt-2 inline-block text-sm font-semibold text-emerald-800 underline" href={`/fundraising/${campaign.slug}`}>{messages.viewPublicCampaign}</Link>
          <CampaignUpdateForm slug={campaign.slug} />
        </>}
        {["active", "completed"].includes(campaign.status) && <details className="mt-4 border-t border-slate-200 pt-3">
          <summary className="cursor-pointer font-semibold">{messages.requestPayout}</summary>
          <p className="mt-2 text-sm text-slate-600">{messages.payoutExplanation}</p>
          <TrustActionForm endpoint={`/api/fundraising/campaigns/${encodeURIComponent(campaign.slug)}/payouts`} fields={[{ name: "requestedAmountKes", label: messages.amountWholeKes, type: "number" }, { name: "note", label: messages.note, required: false, maxLength: 500 }]} label={messages.requestFinanceReview} />
        </details>}
        {campaign.payoutRequests.map((request) => <p key={request.id} className="mt-2 border-t border-slate-100 pt-2 text-sm text-slate-600">KES {(Number(request.requestedAmountCents) / 100).toLocaleString(numberLocale)} · {request.status}{request.payouts.map((payout) => ` · ${payout.status}`).join("")} {request.reviewNote}</p>)}
        {!['cancelled', 'completed'].includes(campaign.status) && <details className="mt-4 border-t border-slate-200 pt-3">
          <summary className="cursor-pointer text-rose-800">{messages.cancelCampaign}</summary>
          <p className="mt-2 text-sm text-slate-600">{messages.cancellationNotice}</p>
          <TrustActionForm endpoint="/api/fundraising/creator" method="PATCH" values={{ slug: campaign.slug, status: "cancelled" }} fields={[{ name: "reason", label: messages.cancellationReason, minLength: 10 }]} label={messages.confirmCancellation} />
        </details>}
      </article>)}
    </div>
  </main>;
}
