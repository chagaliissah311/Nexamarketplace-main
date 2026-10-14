"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";

const fetcher = (url) => fetch(url).then((res) => res.json());

function ImageWithFallback({ src, alt, className }) {
  const [broken, setBroken] = useState(false);
  if (!src || broken) {
    return <div className={`${className} bg-slate-100 rounded flex items-center justify-center text-slate-400 text-xs`}>?</div>;
  }
  return (
    <Image
      src={src}
      alt={alt || ""}
      width={128}
      height={128}
      className={className}
      onError={() => setBroken(true)}
    />
  );
}

export default function NomineeProfilePage() {
  const params = useParams();
  const id = params?.id;
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    fetch(`/api/votes/nominees/${id}/analytics`)
      .then((r) => r.json())
      .then((res) => { if (res.success) setData(res.data); })
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <div className="max-w-3xl mx-auto px-4 py-20 text-center text-slate-400">Loading nominee...</div>;
  if (!data) return <div className="max-w-3xl mx-auto px-4 py-20 text-center text-slate-400">Nominee not found.</div>;

  const { option, totalVotes, totalRevenue, categoryRank, categoryTotal, votes } = data;
  const votingUrl = typeof window !== "undefined" ? `${window.location.origin}/votes?nominee=${encodeURIComponent(option.votingSlug)}` : "";

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <div className="bg-white rounded-2xl shadow p-6 flex flex-col sm:flex-row gap-6">
        <ImageWithFallback src={option.imageUrl} alt={option.name} className="h-32 w-32 rounded-xl object-cover" />
        <div className="flex-1">
          <h1 className="text-3xl font-bold">{option.name}</h1>
          <div className="text-slate-500 mt-1">{option.category.replace(/_/g, " ")}</div>
          {option.bio && <p className="text-slate-600 mt-3">{option.bio}</p>}
          <div className="flex flex-wrap gap-3 mt-4">
            <Link href={`/votes?nominee=${encodeURIComponent(option.votingSlug)}`} className="rounded-lg bg-red-600 px-4 py-2 font-semibold text-white hover:bg-red-700">Vote for {option.name}</Link>
            <button onClick={() => navigator.share ? navigator.share({ title: `Vote for ${option.name}`, url: votingUrl }) : navigator.clipboard.writeText(votingUrl)} className="rounded-lg border border-slate-300 px-4 py-2 font-semibold text-slate-700">Share voting link</button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-6">
            <div className="bg-gray-50 rounded-lg p-3 text-center">
              <div className="text-2xl font-bold">{totalVotes.toLocaleString()}</div>
              <div className="text-xs text-slate-400">Votes</div>
            </div>
            <div className="bg-gray-50 rounded-lg p-3 text-center">
              <div className="text-2xl font-bold text-green-600">KES {(totalRevenue / 100).toLocaleString()}</div>
              <div className="text-xs text-slate-400">Revenue</div>
            </div>
            <div className="bg-gray-50 rounded-lg p-3 text-center">
              <div className="text-2xl font-bold">#{categoryRank}</div>
              <div className="text-xs text-slate-400">Category Rank</div>
            </div>
            <div className="bg-gray-50 rounded-lg p-3 text-center">
              <div className="text-2xl font-bold">{categoryTotal}</div>
              <div className="text-xs text-slate-400">In Category</div>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-8 bg-white rounded-2xl shadow p-6">
        <h2 className="font-semibold text-lg mb-4">Recent Votes</h2>
        <div className="space-y-2">
          {votes.slice(0, 20).map((v) => (
            <div key={v.id} className="flex items-center justify-between p-3 rounded-lg border border-gray-100">
              <div>
                <div className="font-medium text-sm">{v.user?.name || "Anonymous"}</div>
                <div className="text-xs text-slate-400">{new Date(v.createdAt).toLocaleString()}</div>
              </div>
              <div className="text-right">
                <div className="font-bold">{v.voteCount} vote(s)</div>
                <div className="text-xs text-slate-400">KES {(v.totalPrice / 100).toLocaleString()}</div>
              </div>
            </div>
          ))}
          {votes.length === 0 && <p className="text-slate-400 text-center py-8">No votes yet.</p>}
        </div>
      </div>
    </div>
  );
}
