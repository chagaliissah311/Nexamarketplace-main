import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BadgeCheck, CalendarDays, Clock3, HeartHandshake } from "lucide-react";
import CampaignCard from "@/components/fundraising/CampaignCard";
import CampaignDonateForm from "@/components/fundraising/CampaignDonateForm";
import CampaignLiveTracking from "@/components/fundraising/CampaignLiveTracking";
import CampaignShareButton from "@/components/fundraising/CampaignShareButton";
import CampaignReportForm from "@/components/fundraising/CampaignReportForm";
import CampaignUpdateForm from "@/components/fundraising/CampaignUpdateForm";
import { getPublicCampaignActivity, getFundraisingFeeConfig, getPublicCampaignBySlug, getPublicCampaignPage, listPublicFundraisingCampaignUpdates } from "@/modules/fundraising";
import { auth } from "@clerk/nextjs/server";
import { cookies } from "next/headers";
import { getFundraisingMessages } from "@/lib/fundraisingMessages";
import { canOptimizeFundraisingImage } from "@/lib/fundraisingImages";

export const revalidate = 300;

function getDaysLeft(expiresAt) {
  if (!expiresAt) return null;
  return Math.max(0, Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 86_400_000));
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const campaign = await getPublicCampaignBySlug(slug);
  if (!campaign) return { title: "Campaign not found | NexaAfriqa" };

  const description = campaign.summary.slice(0, 160);
  const siteBaseUrl = process.env.NEXT_PUBLIC_BASE_URL || "https://nexaafriqa.com";
  const shareImage = new URL(`/fundraising/${campaign.slug}/opengraph-image`, siteBaseUrl).toString();
  return {
    metadataBase: new URL(siteBaseUrl),
    title: `${campaign.title} | NexaAfriqa Fundraising`,
    description,
    openGraph: {
      title: campaign.title,
      description,
      type: "website",
      siteName: "NexaAfriqa",
      url: new URL(`/fundraising/${campaign.slug}`, siteBaseUrl).toString(),
      images: [{ url: shareImage, alt: campaign.title }],
    },
    twitter: {
      card: campaign.coverImageUrl ? "summary_large_image" : "summary",
      title: campaign.title,
      description,
      images: [shareImage],
    },
  };
}

export default async function PublicCampaignPage({ params, searchParams }) {
  const locale = (await cookies()).get("fundraising_locale")?.value === "sw" ? "sw" : "en";
  const messages = getFundraisingMessages(locale);
  const { slug } = await params;
  const query = await searchParams;
  const initialDonationId = typeof query?.donationId === "string" ? query.donationId : null;
  const campaign = await getPublicCampaignBySlug(slug);
  if (!campaign) notFound();

  const goal = Number(campaign.goalAmountCents);
  const daysLeft = getDaysLeft(campaign.expiresAt);
  const hasCover = canOptimizeFundraisingImage(campaign.coverImageUrl);
  const hasOrganizerImage = canOptimizeFundraisingImage(campaign.organizer.image);
  const [{ userId }, related, initialActivity, updates] = await Promise.all([
    auth(),
    getPublicCampaignPage({ categoryId: campaign.categoryId, page: 1, pageSize: 4 }),
    getPublicCampaignActivity(campaign.slug),
    listPublicFundraisingCampaignUpdates(campaign.slug),
  ]);
  const relatedCampaigns = related.items.filter((item) => item.id !== campaign.id).slice(0, 3);
  const feeConfig = getFundraisingFeeConfig();
  const campaignUrl = new URL(`/fundraising/${campaign.slug}`, process.env.NEXT_PUBLIC_BASE_URL || "https://nexaafriqa.com").toString();

  return (
    <main className="min-h-screen bg-[#f7f8f4] pb-28 text-slate-900 md:pb-16">
      <div className="mx-auto max-w-7xl px-4 py-6 sm:py-9 lg:px-8">
        <Link href="/fundraising" className="inline-flex min-h-9 items-center text-sm font-semibold text-slate-600 transition hover:text-emerald-800">← {messages.discover}</Link>

        <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="relative aspect-[16/8] max-h-[560px] min-h-56 bg-slate-100 sm:aspect-[16/7]">
            {hasCover ? (
              <Image src={campaign.coverImageUrl} alt={campaign.title} fill priority sizes="(max-width: 1280px) 100vw, 1200px" unoptimized={!canOptimizeFundraisingImage(campaign.coverImageUrl)} className="object-cover" />
            ) : (
              <div className="flex h-full items-center justify-center bg-[linear-gradient(135deg,#d8f3e7_0%,#f4ead7_55%,#e7f0f2_100%)] px-6 text-center">
                <div>
                  <HeartHandshake className="mx-auto text-emerald-800" size={38} aria-hidden="true" />
                  <p className="mt-3 text-lg font-semibold text-slate-800">A community coming together</p>
                </div>
              </div>
            )}
          </div>
          <div className="px-5 py-6 sm:px-8 sm:py-8">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-900">{campaign.category}</span>
              <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900">{campaign.organizer.isVerified ? messages.verifiedOrganizer : messages.organizerPending}</span>
            </div>
            <div className="mt-3 flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
              <div className="max-w-4xl">
                <h1 className="text-3xl font-bold leading-tight sm:text-4xl">{campaign.title}</h1>
                <p className="mt-3 max-w-3xl text-base leading-7 text-slate-600">{campaign.summary}</p>
              </div>
              <div className="hidden shrink-0 lg:block"><CampaignShareButton title={campaign.title} url={campaignUrl} /></div>
            </div>
            <div className="mt-5 lg:hidden"><CampaignShareButton title={campaign.title} url={campaignUrl} /></div>
          </div>
        </div>

        <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="min-w-0 space-y-6">
            {canOptimizeFundraisingImage(campaign.beneficiaryPhotoUrl) && <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7" aria-labelledby="campaign-beneficiary-photo"><h2 id="campaign-beneficiary-photo" className="text-2xl font-bold">{locale === "sw" ? "Mnufaika wa mchango" : "Who you’re supporting"}</h2><Image src={campaign.beneficiaryPhotoUrl} alt={locale === "sw" ? "Picha ya mnufaika wa mchango" : "The beneficiary of this fundraiser"} width={640} height={640} sizes="(max-width: 640px) 100vw, 480px" className="mt-5 max-h-[520px] w-full rounded-xl object-contain" /></section>}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7" aria-labelledby="campaign-story">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-800">{messages.story}</p>
                  <h2 id="campaign-story" className="mt-1 text-2xl font-bold">{messages.campaignStory}</h2>
                </div>
                <span className="hidden rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900 sm:inline-flex">{messages.submittedByOrganizer}</span>
              </div>
              <div className="mt-6 whitespace-pre-line break-words text-[15px] leading-7 text-slate-700">{campaign.story}</div>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7" aria-labelledby="campaign-transparency">
              <div className="flex items-center justify-between gap-3">
                <div><p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-800">{messages.transparency}</p><h2 id="campaign-transparency" className="mt-1 text-xl font-bold">{messages.transparency}</h2></div>
                <Link href="/fundraising/protection" className="text-sm font-semibold text-emerald-800 underline">{messages.moneyProtected}</Link>
              </div>
              <dl className="mt-4 grid gap-3 sm:grid-cols-2">
                {[["Donations received", campaign.transparency.totalGiftCents], ["Platform fees", campaign.transparency.platformFeeCents], ["Payment provider fees", campaign.transparency.providerFeeCents], ["Beneficiary receives", campaign.transparency.beneficiaryAmountCents]].map(([label, cents]) => <div key={label} className="flex justify-between gap-3 border-t border-slate-100 pt-2 text-sm"><dt className="text-slate-600">{label}</dt><dd className="font-semibold">KES {(Number(cents) / 100).toLocaleString("en-KE", { minimumFractionDigits: 2 })}</dd></div>)}
              </dl>
              <p className="mt-3 text-xs text-slate-500">Totals include confirmed donations and reflect the recorded allocation; individual payment tariffs may vary.</p>
            </section>

            <section id="campaign-updates" className="scroll-mt-20 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7" aria-labelledby="campaign-updates-heading">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-800">{messages.campaignOwnerUpdates}</p>
              <h2 id="campaign-updates-heading" className="mt-1 text-xl font-bold">{messages.campaignUpdates}</h2>
              {updates?.length ? <ol className="mt-4 space-y-5">{updates.map((update) => <li key={update.id} className="border-t border-slate-200 pt-4"><h3 className="font-semibold">{update.title}</h3><p className="mt-1 text-xs text-slate-500">{update.author.name} · {new Date(update.createdAt).toLocaleDateString(locale === "sw" ? "sw-KE" : "en-KE", { dateStyle: "medium" })}</p><p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-700">{update.body}</p></li>)}</ol> : <p className="mt-4 text-sm text-slate-600">{messages.noCampaignUpdates}</p>}
              {userId === campaign.ownerId && <CampaignUpdateForm slug={campaign.slug} />}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7" aria-labelledby="organizer-heading">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-500">{messages.organizer}</p>
              <h2 id="organizer-heading" className="sr-only">Organizer information</h2>
              <div className="mt-4 flex items-center gap-4">
                {hasOrganizerImage ? (
                  <Image src={campaign.organizer.image} alt="" width={56} height={56} unoptimized={!canOptimizeFundraisingImage(campaign.organizer.image)} className="size-14 rounded-full object-cover" />
                ) : (
                  <div className="grid size-14 shrink-0 place-items-center rounded-full bg-slate-100 text-lg font-bold text-slate-600" aria-hidden="true">{campaign.organizer.name.trim().charAt(0).toUpperCase()}</div>
                )}
                <div className="min-w-0">
                  <p className="break-words font-semibold text-slate-900">{campaign.organizer.name}</p>
                  <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-600">
                    {campaign.organizer.isVerified ? <><BadgeCheck size={16} className="text-emerald-700" aria-hidden="true" /> {messages.identityVerified}</> : messages.organizerPending}
                  </p>
                </div>
              </div>
            </section>
          </div>

          <aside className="space-y-5 lg:sticky lg:top-6">
            <div className="space-y-5">
              <CampaignLiveTracking slug={campaign.slug} goalAmountCents={campaign.goalAmountCents} initialActivity={initialActivity} />
              <div className="flex items-center gap-2 px-1 text-sm text-slate-600"><Clock3 size={16} className="shrink-0" aria-hidden="true" /><span>{daysLeft === null ? "No deadline" : daysLeft === 0 ? "Ends today" : `${daysLeft} days left`}</span><span aria-hidden="true">·</span><CalendarDays size={16} className="shrink-0" aria-hidden="true" />{campaign.expiresAt ? new Date(campaign.expiresAt).toLocaleDateString("en-KE", { dateStyle: "long" }) : "Open-ended"}</div>
              <CampaignDonateForm campaignId={campaign.id} slug={campaign.slug} feeConfig={feeConfig} initialDonationId={initialDonationId} />
              <CampaignReportForm slug={campaign.slug} />
            </div>
          </aside>
        </div>

        {relatedCampaigns.length ? (
          <section className="mt-12" aria-labelledby="related-campaigns">
            <div className="mb-5 flex items-center justify-between gap-4">
              <h2 id="related-campaigns" className="text-2xl font-bold">{messages.campaignsToExplore}</h2>
              <Link href="/fundraising" className="text-sm font-semibold text-emerald-800 hover:text-emerald-950">{messages.discover}</Link>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {relatedCampaigns.map((item) => <CampaignCard key={item.id} campaign={item} locale={locale} />)}
            </div>
          </section>
        ) : null}
      </div>

      <a href="#donate" className="fixed inset-x-4 bottom-4 z-40 flex min-h-12 items-center justify-center rounded-xl bg-emerald-800 px-5 text-base font-bold text-white shadow-xl shadow-emerald-950/20 transition hover:bg-emerald-900 md:hidden">Donate to this campaign</a>
    </main>
  );
}
