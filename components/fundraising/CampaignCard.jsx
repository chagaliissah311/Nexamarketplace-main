import Image from "next/image";
import Link from "next/link";
import { canOptimizeFundraisingImage } from "@/lib/fundraisingImages";
import { getFundraisingMessages } from "@/lib/fundraisingMessages";

function daysRemaining(expiresAt) {
  if (!expiresAt) return null;
  return Math.max(0, Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 86_400_000));
}

export default function CampaignCard({ campaign, locale = "en" }) {
  const messages = getFundraisingMessages(locale);
  const raised = Number(campaign.raisedAmountCents || 0);
  const goal = Number(campaign.goalAmountCents || 0);
  const progress = goal > 0 ? Math.min(100, (raised / goal) * 100) : 0;
  const progressLabel = new Intl.NumberFormat(locale === "sw" ? "sw-KE" : "en-KE", {
    maximumFractionDigits: progress > 0 && progress < 1 ? 2 : 1,
  }).format(progress);
  const days = daysRemaining(campaign.expiresAt);
  const hasCover = canOptimizeFundraisingImage(campaign.coverImageUrl);
  const numberLocale = locale === "sw" ? "sw-KE" : "en-KE";

  return (
    <article className="group flex min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-lg">
      <Link href={`/fundraising/${campaign.slug}`} className="relative block aspect-[16/10] overflow-hidden bg-slate-100" aria-label={`View ${campaign.title}`}>
        {hasCover ? (
          <Image src={campaign.coverImageUrl} alt="" fill sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw" unoptimized={!canOptimizeFundraisingImage(campaign.coverImageUrl)} className="object-cover transition duration-500 group-hover:scale-[1.03]" />
        ) : (
          <div className="flex h-full items-end bg-[linear-gradient(135deg,#d8f3e7_0%,#f4ead7_55%,#e7f0f2_100%)] p-5">
            <span className="max-w-[75%] text-lg font-semibold text-slate-800">{campaign.category?.name || messages.fundraising}</span>
          </div>
        )}
        <span className="absolute left-3 top-3 rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-slate-700 shadow-sm">{campaign.category?.name || "Community"}</span>
      </Link>
      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <Link href={`/fundraising/${campaign.slug}`} className="line-clamp-2 text-lg font-semibold leading-snug text-slate-900 transition hover:text-emerald-700">
          {campaign.title}
        </Link>
        <p className="mt-2 line-clamp-2 min-h-10 text-sm leading-5 text-slate-600">{campaign.summary}</p>
        <div className="mt-auto pt-5">
          <div className="mb-2 flex items-baseline justify-between gap-3 text-sm">
            <span className="font-semibold text-slate-900">KES {new Intl.NumberFormat(numberLocale, { maximumFractionDigits: 0 }).format(raised / 100)} <span className="font-normal text-slate-500">{messages.raised}</span></span>
            <span className="shrink-0 text-slate-500">{progressLabel}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-label="Funding progress" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full min-w-0.5 rounded-full bg-emerald-600 transition-[width]" style={{ width: `${progress}%` }} />
          </div>
          <div className="mt-3 flex justify-between gap-3 text-xs text-slate-500">
            <span>{messages.goal} KES {new Intl.NumberFormat(numberLocale, { maximumFractionDigits: 0 }).format(goal / 100)}</span>
            <span>{campaign.donorCount} {messages.donors}{days === null ? "" : ` · ${messages.daysLeft.replace("{count}", String(days))}`}</span>
          </div>
        </div>
      </div>
    </article>
  );
}
