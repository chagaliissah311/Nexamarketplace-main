'use client';

import { useEffect, useState } from "react";
import { Trophy, UsersRound } from "lucide-react";
import { useFundraisingPreferences } from "./FundraisingPreferences";

function formatKes(cents, locale) {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(Number(cents || 0) / 100);
}

export default function CampaignLiveTracking({ slug, goalAmountCents, initialActivity }) {
  const { t, locale } = useFundraisingPreferences();
  const [activity, setActivity] = useState(initialActivity);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const goal = Number(goalAmountCents || 0);
  const raised = Number(activity?.raisedAmountCents || 0);
  const progress = goal > 0 ? Math.min(100, (raised / goal) * 100) : 0;
  const progressLabel = new Intl.NumberFormat(locale, {
    maximumFractionDigits: progress > 0 && progress < 1 ? 2 : 1,
  }).format(progress);

  useEffect(() => {
    let active = true;
    let timeoutId;

    async function refreshActivity() {
      if (active) setIsRefreshing(true);
      try {
        const query = showLeaderboard ? "?leaderboard=1" : "";
        const response = await fetch(`/api/fundraising/campaigns/${encodeURIComponent(slug)}/activity${query}`, { cache: "no-store" });
        if (!response.ok) throw new Error("Campaign activity could not be refreshed");
        const result = await response.json();
        if (active) setActivity(result);
      } catch {
        // Keep the last confirmed values visible if polling is briefly unavailable.
      } finally {
        if (active) {
          setIsRefreshing(false);
          if (document.visibilityState === "visible") timeoutId = window.setTimeout(refreshActivity, 30_000);
        }
      }
    }

    function onVisibilityChange() {
      if (document.visibilityState === "visible") {
        window.clearTimeout(timeoutId);
        refreshActivity();
      }
    }

    document.addEventListener("visibilitychange", onVisibilityChange);
    refreshActivity();
    return () => {
      active = false;
      window.clearTimeout(timeoutId);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [showLeaderboard, slug]);

  const numberLocale = locale === "sw" ? "sw-KE" : "en-KE";
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" aria-label={t("liveActivity")} aria-live="polite">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-3xl font-bold text-slate-900">KES {formatKes(raised, numberLocale)}</p>
          <p className="mt-1 text-sm text-slate-600">{t("raisedOfGoal", { amount: new Intl.NumberFormat(numberLocale, { maximumFractionDigits: 0 }).format(goal / 100) })}</p>
        </div>
        <span className={`mt-2 inline-flex items-center gap-1.5 text-xs font-semibold ${isRefreshing ? "text-slate-400" : "text-emerald-800"}`}>
          <span className={`size-2 rounded-full ${isRefreshing ? "bg-slate-300" : "animate-pulse bg-emerald-600"}`} />
          {t("live")}
        </span>
      </div>
      <div className="mt-5 h-3 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-label="Live campaign funding progress" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full min-w-0.5 rounded-full bg-emerald-700 transition-[width] duration-700 ease-out" style={{ width: `${progress}%` }} />
      </div>
      <div className="mt-2 flex justify-between text-sm"><span className="font-semibold text-emerald-900">{t("percentFunded", { percent: progressLabel })}</span><span className="text-slate-500"><UsersRound className="mr-1 inline size-4" aria-hidden="true" />{activity?.donorCount || 0} {t("donors")}</span></div>

      <div className="mt-6 border-t border-slate-100 pt-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-semibold text-slate-900">{t("recentDonations")}</h3>
          <button type="button" onClick={() => setShowLeaderboard((value) => !value)} aria-expanded={showLeaderboard} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50">
            <Trophy size={14} aria-hidden="true" /> {showLeaderboard ? t("hideLeaderboard") : t("leaderboard")}
          </button>
        </div>

        {activity?.recentDonations?.length ? (
          <ul className="mt-3 divide-y divide-slate-100">
            {activity.recentDonations.map((donation) => (
              <li key={donation.id} className="py-3 first:pt-1">
                <div className="flex items-start justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-900">{donation.donorName}</p>
                    {donation.message ? <p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-500">“{donation.message}”</p> : null}
                  </div>
                  <span className="shrink-0 font-semibold text-emerald-900">KES {formatKes(donation.amountCents, numberLocale)}</span>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 rounded-xl bg-slate-50 px-3 py-4 text-sm text-slate-600">{t("firstSupporter")}</p>
        )}

        {showLeaderboard ? (
          <div className="mt-4 border-t border-slate-100 pt-4">
            <h4 className="text-sm font-semibold text-slate-900">{t("supportersOptedIn")}</h4>
            {activity?.leaderboard?.length ? (
              <ol className="mt-2 space-y-2">
                {activity.leaderboard.map((entry, index) => (
                  <li key={`${entry.name}-${index}`} className="flex items-center justify-between gap-3 text-sm">
                    <span className="min-w-0 truncate text-slate-700"><span className="mr-2 text-xs text-slate-400">{index + 1}</span>{entry.name}</span>
                    <span className="shrink-0 font-medium text-slate-900">KES {formatKes(entry.amountCents, numberLocale)}</span>
                  </li>
                ))}
              </ol>
            ) : <p className="mt-2 text-sm text-slate-500">{t("noLeaderboard")}</p>}
          </div>
        ) : null}
      </div>
    </section>
  );
}
