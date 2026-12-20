import Link from "next/link";
import TrustActionForm from "@/components/fundraising/TrustActionForm";
import { auth } from "@clerk/nextjs/server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { BadgeCheck, Download, HeartHandshake, Repeat2 } from "lucide-react";
import RecurringPlanControls from "@/components/fundraising/RecurringPlanControls";
import { getFundraisingDonorDashboard } from "@/modules/fundraising";
import { getFundraisingMessages } from "@/lib/fundraisingMessages";
import { createShareMetadata } from "@/lib/shareMetadata";

export const dynamic = "force-dynamic";

function formatKes(cents, locale) {
  return new Intl.NumberFormat(locale === "sw" ? "sw-KE" : "en-KE", { minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(Number(cents || 0) / 100);
}

export const metadata = createShareMetadata({
  title: "My giving | NexaAfriqa",
  description: "View your fundraising donation history, receipts, and monthly plans.",
  path: "/fundraising/dashboard",
  noindex: true,
});

export default async function FundraisingDonorDashboardPage() {
  const locale = (await cookies()).get("fundraising_locale")?.value === "sw" ? "sw" : "en";
  const messages = getFundraisingMessages(locale);
  const { userId } = await auth();
  if (!userId) redirect("/sign-in?redirect_url=%2Ffundraising%2Fdashboard");

  const dashboard = await getFundraisingDonorDashboard(userId);
  return (
    <main className="min-h-screen bg-[#f7f8f4] px-4 py-8 text-slate-900 sm:py-12">
      <div className="mx-auto max-w-5xl">
        <Link href="/fundraising" className="text-sm font-semibold text-emerald-800 hover:text-emerald-950">← {messages.discover}</Link>
        <div className="mt-5 flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-800">{messages.yourImpact}</p>
            <h1 className="mt-2 text-3xl font-bold">{messages.myGiving}</h1>
            <div className="mt-3 flex gap-4 text-sm text-emerald-800"><Link href="/fundraising/manage">{messages.myCampaigns} / {messages.requestPayout}</Link><Link href="/fundraising/disputes">{messages.myDisputes}</Link></div>
          </div>
          <Link href="/fundraising" className="inline-flex min-h-10 items-center justify-center rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-700">{messages.discover}</Link>
        </div>

        <section className="mt-6 grid gap-4 sm:grid-cols-[1fr_1.5fr]" aria-label="Lifetime giving summary">
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5">
            <p className="text-sm font-medium text-emerald-900">{messages.lifetimeGiving}</p>
            <p className="mt-2 text-3xl font-bold text-slate-900">KES {formatKes(dashboard.lifetimeAmountCents, locale)}</p>
          </div>
          <div className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5">
            <span className="grid size-12 shrink-0 place-items-center rounded-full bg-amber-50 text-amber-800"><BadgeCheck size={24} aria-hidden="true" /></span>
            <div>
              <p className="text-sm text-slate-500">{messages.donorTier}</p>
              <p className="text-xl font-bold text-slate-900">{dashboard.tier.name}</p>
              {dashboard.tier.nextTier ? <p className="mt-1 text-xs text-slate-500">{messages.nextTier.replace("{tier}", dashboard.tier.nextTier).replace("{amount}", formatKes(dashboard.tier.nextTierAmountCents, locale))}</p> : <p className="mt-1 text-xs text-slate-500">{messages.highestTier}</p>}
            </div>
          </div>
        </section>

        <section className="mt-10" aria-labelledby="donation-history">
          <div className="mb-4 flex items-center justify-between gap-3"><h2 id="donation-history" className="text-xl font-bold">{messages.donorHistory}</h2><span className="text-sm text-slate-500">{messages.recentConfirmed.replace("{count}", String(dashboard.donations.length))}</span></div>
          {dashboard.donations.length ? (
            <div className="divide-y divide-slate-200 border-y border-slate-200">
              {dashboard.donations.map((donation) => (
                <article key={donation.id} className="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center">
                  <div className="min-w-0">
                    <Link href={`/fundraising/${donation.campaign.slug}`} className="font-semibold text-slate-900 hover:text-emerald-800">{donation.campaign.title}</Link>
                    <p className="mt-1 text-sm text-slate-500">{donation.confirmedAt ? new Date(donation.confirmedAt).toLocaleDateString(locale === "sw" ? "sw-KE" : "en-KE", { dateStyle: "medium" }) : messages.donationConfirmed} · {donation.paymentProvider === "mpesa" ? "M-Pesa" : donation.paymentProvider === "payhero" ? "PayHero" : "Pesapal"}{donation.providerReceipt ? ` · ${donation.providerReceipt}` : ""}</p>
                  </div>
                  <div className="flex items-center justify-between gap-4 sm:justify-end">
                    <span className="font-semibold text-slate-900">KES {formatKes(donation.amountCents, locale)}</span>
                    <details><summary className="cursor-pointer text-sm">{messages.disputeRefund}</summary><TrustActionForm endpoint="/api/fundraising/disputes" values={{ donationId: donation.id }} fields={[{ name: "reason", label: messages.describeIssue, minLength: 10 }]} label={messages.openDispute} /></details>
                    <a href={`/api/fundraising/donations/${encodeURIComponent(donation.id)}/receipt`} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 px-3 text-sm font-semibold text-slate-700 hover:bg-white"><Download size={15} aria-hidden="true" /> Receipt</a>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="border-y border-slate-200 py-10 text-center"><HeartHandshake className="mx-auto text-emerald-800" size={28} aria-hidden="true" /><p className="mt-3 font-semibold">{messages.noGivingHistory}</p><Link href="/fundraising" className="mt-4 inline-flex min-h-10 items-center rounded-lg bg-emerald-800 px-4 text-sm font-semibold text-white hover:bg-emerald-900">{messages.exploreCampaigns}</Link></div>
          )}
        </section>

        <section className="mt-10" aria-labelledby="recurring-plans">
          <div className="mb-4 flex items-center gap-2"><Repeat2 size={19} className="text-emerald-800" aria-hidden="true" /><h2 id="recurring-plans" className="text-xl font-bold">{messages.monthlyPlans}</h2></div>
          {dashboard.recurringPlans.length ? (
            <div className="divide-y divide-slate-200 border-y border-slate-200">
              {dashboard.recurringPlans.map((plan) => (
                <article key={plan.id} className="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center">
                  <div className="min-w-0"><Link href={`/fundraising/${plan.campaign.slug}`} className="font-semibold text-slate-900 hover:text-emerald-800">{plan.campaign.title}</Link><p className="mt-1 text-sm text-slate-500">KES {formatKes(plan.amountCents, locale)} · {messages.monthlyPlans} · {new Date(plan.nextChargeAt).toLocaleDateString(locale === "sw" ? "sw-KE" : "en-KE", { dateStyle: "medium" })}</p>{plan.failureCount ? <p className="mt-1 text-xs text-amber-800">{plan.failureCount} {messages.failedAttempts}</p> : null}</div>
                  <RecurringPlanControls planId={plan.id} status={plan.status} />
                </article>
              ))}
            </div>
          ) : <p className="border-y border-slate-200 py-7 text-sm text-slate-600">{messages.noMonthlyPlans}</p>}
        </section>
      </div>
    </main>
  );
}
