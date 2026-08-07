'use client';

import { useState } from "react";
import useSWR from "swr";
import Image from "next/image";
import Link from "next/link";
import VotingCountdown from "./VotingCountdown";

const fetcher = (url) => fetch(url).then((r) => r.json()).then((r) => r.data);

function VoteImage({ src, alt }) {
  const [broken, setBroken] = useState(false);
  if (!src || broken) {
    return (
      <div className="h-24 w-24 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 text-xs">
        ?
      </div>
    );
  }
  return (
    <Image
      src={src}
      alt={alt || ""}
      width={128}
      height={128}
      className="h-24 w-24 rounded-full object-cover"
      onError={() => setBroken(true)}
    />
  );
}

export default function HomepageLiveVoting({ limit = 6 }) {
  const { data: leaderboardData, isLoading: leaderboardLoading } = useSWR(
    `/api/votes/leaderboard?limit=${limit}`,
    fetcher,
    { refreshInterval: 4000, revalidateOnFocus: true }
  );

  const { data: activePoll } = useSWR(
    `/api/votes/polls?active=true`,
    fetcher,
    { refreshInterval: 10000, revalidateOnFocus: true }
  );

  if (activePoll && activePoll.endsAt && new Date(activePoll.endsAt) < new Date()) {
    return (
      <section className="mx-6 my-20 max-w-7xl mx-auto">
        <div className="text-center">
          <h2 className="text-3xl font-bold text-slate-900">Voting</h2>
          <p className="text-slate-500 mt-2">The competition has ended. Thank you for participating!</p>
        </div>
      </section>
    );
  }

  if (leaderboardLoading || !leaderboardData?.length) return null;

  return (
    <section className="mx-6 my-20 max-w-7xl mx-auto">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-3xl font-bold text-slate-900">Live Voting</h2>
          <p className="text-slate-500 mt-1">Top contestants updating in real time</p>
        </div>
        <Link
          href="/votes"
          className="text-sm font-semibold text-violet-600 hover:text-violet-500"
        >
          View all nominees →
        </Link>
      </div>

      <div className="mb-8">
        <VotingCountdown poll={activePoll} />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-8">
        {leaderboardData.map((item, idx) => (
          <Link
            key={item.id}
            href={`/votes/nominees/${item.id}`}
            className="group bg-white rounded-2xl border border-slate-200 p-6 text-center hover:shadow-md transition"
          >
            <div className="relative mx-auto h-28 w-28 mb-4">
              <VoteImage src={item.imageUrl} alt={item.name} />
              {idx < 3 && (
                <span className="absolute -top-1 -right-1 bg-slate-900 text-white text-xs font-bold rounded-full h-5 w-5 flex items-center justify-center">
                  {idx + 1}
                </span>
              )}
            </div>
            <h3 className="text-sm font-semibold text-slate-900 capitalize line-clamp-1">
              {item.name}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 uppercase tracking-wide">
              {item.category.replace(/_/g, " ")}
            </p>
            <div className="mt-2 text-lg font-bold text-violet-600">
              {item.voteCount?.toLocaleString?.() ?? item.voteCount}
            </div>
            <div className="text-[11px] text-slate-400">votes</div>
          </Link>
        ))}
      </div>
    </section>
  );
}
