"use client";

import useSWR from "swr";

const fetcher = (url) => fetch(url).then((r) => r.json()).then((r) => r.data);

export default function LiveVoteBanner({ limit = 3, category }) {
  const { data, isLoading } = useSWR(
    `/api/votes/leaderboard?limit=${limit}${category ? `&category=${category}` : ""}`,
    fetcher,
    { refreshInterval: 4000, revalidateOnFocus: true }
  );

  if (isLoading || !data?.length) return null;

  const medals = ["🥇", "🥈", "🥉"];
  const maxVotes = Math.max(...data.map((d) => d.voteCount), 1);

  return (
    <div className="w-full bg-gradient-to-r from-red-600 to-orange-500 rounded-2xl shadow-lg overflow-hidden">
      <div className="bg-black/20 px-6 py-3 flex items-center justify-between">
        <span className="text-white/90 text-sm font-medium tracking-wide uppercase">🔥 Live Voting Leaderboard</span>
        <span className="text-white/70 text-xs">Updates every 4s</span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 divide-x divide-white/10">
        {data.map((item, idx) => (
          <div key={item.id} className="px-6 py-5 text-center text-white relative">
            <div className="text-4xl mb-2">{medals[idx] || `#${idx + 1}`}</div>
            <div className="font-bold text-lg leading-tight capitalize">{item.name}</div>
            <div className="text-white/70 text-xs mt-0.5 uppercase tracking-wider">{item.category.replace(/_/g, " ")}</div>

            {/* Animated bar */}
            <div className="mt-3 w-full bg-black/20 rounded-full h-2 overflow-hidden">
              <div
                className="bg-white h-full rounded-full transition-all duration-1000 ease-out"
                style={{ width: `${(item.voteCount / maxVotes) * 100}%` }}
              />
            </div>

            <div className="mt-2 text-2xl font-bold">{item.voteCount.toLocaleString()}</div>
            <div className="text-white/80 text-xs">votes</div>
            <div className="text-white/60 text-xs mt-1">KES {(Number(item.totalRevenue || 0) / 100).toLocaleString()} raised</div>
          </div>
        ))}
      </div>
    </div>
  );
}