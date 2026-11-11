"use client";

import PaymentAvailability from "@/components/PaymentAvailability";
import Image from "next/image";
import { useState, useEffect, useCallback, useRef } from "react";
import { useAuth } from "@clerk/nextjs";
import { PAYMENT_PROVIDER_LABELS } from "@/lib/paymentProviders";
import { usePaymentProviders } from "@/lib/usePaymentProviders";
import useSWR from "swr";
import VotingCountdown from "@/components/VotingCountdown";

const UNIT_PRICE = 10;

const PAYMENT_STATES = {
  PENDING: { label: "Pending", color: "bg-yellow-100 text-yellow-700", icon: "⏳" },
  PROCESSING: { label: "Processing", color: "bg-blue-100 text-blue-700", icon: "🔄" },
  COMPLETED: { label: "Paid", color: "bg-green-100 text-green-700", icon: "✅" },
  FAILED: { label: "Failed", color: "bg-red-100 text-red-700", icon: "❌" },
  EXPIRED: { label: "Expired", color: "bg-gray-100 text-gray-700", icon: "⏰" },
  REFUNDED: { label: "Refunded", color: "bg-purple-100 text-purple-700", icon: "💸" },
};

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

function generateReceiptNumber() {
  return `NX-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
}

export default function VotePage() {
  const { userId, isSignedIn } = useAuth();
  const { providers: paymentProviders, loading: providersLoading, error: providersError } = usePaymentProviders();
  const [catalog, setCatalog] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState("");
  const [selectedOption, setSelectedOption] = useState(null);
  const [voteCount, setVoteCount] = useState(1);
  const [phoneNumber, setPhoneNumber] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("");
  const [voting, setVoting] = useState(false);
  const [userVotes, setUserVotes] = useState([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [showConfirm, setShowConfirm] = useState(false);
  const [pendingVote, setPendingVote] = useState(null);
  const [receiptNumber, setReceiptNumber] = useState("");
  const [userPhone, setUserPhone] = useState("");
  const [activePolls, setActivePolls] = useState([]);
  const [selectedPollId, setSelectedPollId] = useState("");
  const [nomineeSlug, setNomineeSlug] = useState("");
  const activePoll = activePolls.find((poll) => poll.id === selectedPollId) || activePolls[0] || null;
  const [pollState, setPollState] = useState({ isLive: false, isUpcoming: false, isEnded: false });
  const historyRequestRef = useRef(null);
  const userVotesRef = useRef(userVotes);

  useEffect(() => {
    if (!paymentProviders.includes(paymentMethod)) setPaymentMethod(paymentProviders[0] || "");
  }, [paymentMethod, paymentProviders]);

  useEffect(() => {
    userVotesRef.current = userVotes;
  }, [userVotes]);

  const refreshVoteHistory = useCallback(async () => {
    if (historyRequestRef.current) return;
    const controller = new AbortController();
    historyRequestRef.current = controller;
    try {
      const response = await fetch("/api/votes?history=me", { signal: controller.signal });
      if (!response.ok) return;
      const result = await response.json();
      if (result.success) setUserVotes(result.data || []);
    } catch (error) {
      if (error?.name !== "AbortError") return;
    } finally {
      if (historyRequestRef.current === controller) historyRequestRef.current = null;
    }
  }, []);

  const { data: leaderboardData, mutate: mutateLeaderboard } = useSWR(
    "/api/votes/leaderboard",
    fetcher,
    { refreshInterval: 30000, revalidateOnFocus: false }
  );

  useEffect(() => {
    const slug = new URLSearchParams(window.location.search).get("nominee");
    if (slug) setNomineeSlug(slug);
  }, []);

  useEffect(() => {
    if (!nomineeSlug) return;
    fetch(`/api/votes/nominees/${encodeURIComponent(nomineeSlug)}/analytics`)
      .then((response) => response.json())
      .then((result) => {
        if (result.success && result.data.option.pollId) setSelectedPollId(result.data.option.pollId);
      })
      .catch(() => {});
  }, [nomineeSlug]);

  useEffect(() => {
    if (!nomineeSlug || !catalog.length) return;
    const nominee = catalog.flatMap((group) => group.options).find((option) => option.votingSlug === nomineeSlug);
    if (!nominee) return;
    setSelectedCategory(nominee.category);
    setSelectedOption(nominee.id);
  }, [catalog, nomineeSlug]);

  useEffect(() => {
    fetch("/api/votes/polls?active=all")
      .then((r) => r.json())
      .then((res) => {
        if (res.success) {
          const polls = res.data || [];
          setActivePolls(polls);
          setSelectedPollId((current) => current || polls[0]?.id || "");
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!selectedPollId) {
      setCatalog([]);
      setLoadingCatalog(false);
      return;
    }
    setLoadingCatalog(true);
    setSelectedCategory("");
    setSelectedOption(null);
    fetch(`/api/votes?catalog=true&pollId=${encodeURIComponent(selectedPollId)}`)
      .then((r) => r.json())
      .then((res) => { if (res.success) setCatalog(res.data || []); })
      .catch(() => {})
      .finally(() => setLoadingCatalog(false));
  }, [selectedPollId]);

  useEffect(() => {
    if (!isSignedIn || !userId) return;
    refreshVoteHistory();
  }, [isSignedIn, userId, refreshVoteHistory]);

  useEffect(() => {
    if (!isSignedIn || !userId) return;
    const interval = setInterval(() => {
      const hasPending = userVotesRef.current.some((v) => v.paymentStatus === "PENDING" || v.paymentStatus === "PROCESSING");
      if (hasPending) refreshVoteHistory();
    }, 15000);
    return () => clearInterval(interval);
  }, [isSignedIn, userId, refreshVoteHistory]);

  useEffect(() => {
    if (!isSignedIn || !userId) return;
    fetch("/api/user/profile")
      .then((r) => r.json())
      .then((res) => { if (res.success) setUserPhone(res.phoneNumber || ""); });
  }, [isSignedIn, userId]);

  useEffect(() => {
    if (!isSignedIn) return;
    const saved = localStorage.getItem("votePhone");
    if (saved && !userPhone) setPhoneNumber(saved);
  }, [isSignedIn, userPhone]);

  const categoryList = catalog.find((c) => c.value === selectedCategory);
  const filteredOptions = categoryList
    ? categoryList.options.filter((o) => o.name.toLowerCase().includes(searchQuery.toLowerCase()))
    : [];
  const totalPay = voteCount * UNIT_PRICE;

  const savePhoneToProfile = useCallback(async (phone) => {
    if (!isSignedIn || !userId) return;
    try {
      await fetch("/api/user/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phoneNumber: phone }),
      });
      setUserPhone(phone);
    } catch {}
  }, [isSignedIn, userId]);

  const handleVoteClick = () => {
    if (!isSignedIn) return alert("Please sign in to vote.");
    if (!paymentProviders.includes(paymentMethod)) return alert("Choose an available payment method.");
    if (!selectedOption) return alert("Pick a nominee from the list.");
    if (!pollState.isLive) return alert("Voting is not open right now.");
    if (!voteCount || voteCount < 1 || voteCount > 1000) return alert("Enter 1-1000 votes.");
    const phone = phoneNumber.replace(/\s/g, "");
    if (!/^[0-9+\- ]{9,15}$/.test(phone)) return alert("Enter valid phone number.");

    setReceiptNumber(generateReceiptNumber());
    setPendingVote({ optionId: selectedOption, voteCount, phone: phone });
    setShowConfirm(true);
  };

  const confirmVote = useCallback(async () => {
    if (!pendingVote) return;
    const { optionId, voteCount, phone } = pendingVote;
    setVoting(true);
    setShowConfirm(false);
    try {
      const voteRes = await fetch("/api/votes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ optionId, voteCount, phoneNumber: phone, paymentMethod }),
      });
      const voteData = await voteRes.json();
      if (!voteData.success) throw new Error(voteData.error);

      await savePhoneToProfile(phone);
      localStorage.setItem("votePhone", phone);

      if (paymentMethod === "PAYHERO") {
        const payHeroRes = await fetch("/api/payhero/vote/checkout", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ voteId: voteData.vote.id }),
        });
        const payHeroData = await payHeroRes.json();
        if (!payHeroRes.ok || !payHeroData.redirectUrl) throw new Error(payHeroData.error || "PayHero checkout failed");
        window.location.assign(payHeroData.redirectUrl);
        return;
      }

      const nexusPayResponse = await fetch("/api/stkpush", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderIds: [voteData.vote.id],
          amount: Number(voteData.vote.totalPrice) / 100,
          phone,
        }),
      });
      const nexusPayData = await nexusPayResponse.json();
      if (!nexusPayResponse.ok || !nexusPayData.success) {
        throw new Error(nexusPayData.error || "Nexus Pay checkout failed");
      }
      alert("Confirm the Nexus Pay prompt on your phone. Your vote is recorded after payment is confirmed.");
      await refreshVoteHistory();
    } catch (e) {
      alert(e.message);
    } finally {
      setVoting(false);
      setPendingVote(null);
    }
  }, [pendingVote, paymentMethod, savePhoneToProfile, refreshVoteHistory]);

  const handleReVote = (optionId, optionName) => {
    setSelectedCategory("");
    setSelectedOption(optionId);
    setSearchQuery("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleShare = async (option) => {
    const text = `Vote for ${option.name} in the Entertainment Awards!`;
    const votingUrl = `${window.location.origin}/votes?nominee=${encodeURIComponent(option.votingSlug)}`;
    if (navigator.share) {
      try { await navigator.share({ title: option.name, text, url: votingUrl }); } catch {}
    } else {
      await navigator.clipboard.writeText(`${text}\n${votingUrl}`);
      alert("Link copied to clipboard!");
    }
  };

  const getPaymentState = (status) => PAYMENT_STATES[status] || PAYMENT_STATES.PENDING;

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <h1 className="text-3xl font-bold text-center mb-2">🍿 Entertainment Awards Voting</h1>
      <p className="text-center text-gray-500 mb-8">Pick your favorite. 1 vote = KES 10. Multiply your voice.</p>

      <div className="mb-8">
        {activePolls.length > 1 && (
          <label className="block max-w-md mx-auto mb-4 text-sm font-medium text-gray-700">
            Voting contest
            <select value={selectedPollId} onChange={(e) => setSelectedPollId(e.target.value)} className="mt-1 w-full border rounded-lg px-3 py-2 bg-white">
              {activePolls.map((poll) => <option key={poll.id} value={poll.id}>{poll.title}</option>)}
            </select>
          </label>
        )}
        <VotingCountdown poll={activePoll} onStateChange={setPollState} />
      </div>

      {!isSignedIn ? (
        <p className="text-center py-20 text-lg">Please sign in to vote.</p>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* VOTE FORM */}
          {pollState.isLive ? (
            <div className="lg:col-span-1 bg-white rounded-2xl shadow p-6 space-y-4">
              <h2 className="font-semibold text-lg">Make your vote count</h2>

              <div>
                <label className="block text-sm font-medium mb-1">Category</label>
                <div className="flex flex-wrap gap-2">
                  {catalog.map((c) => (
                    <button
                      key={c.value}
                      onClick={() => { setSelectedCategory(c.value); setSelectedOption(null); setSearchQuery(""); }}
                      className={`px-3 py-1.5 rounded-full text-sm border transition ${selectedCategory === c.value ? "bg-red-600 text-white border-red-600" : "bg-white text-gray-700 border-gray-300 hover:border-red-400"}`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>

              {selectedCategory && (
                <div>
                  <label className="block text-sm font-medium mb-1">Search Nominees</label>
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search by name..."
                    className="w-full border rounded-lg px-3 py-2 mb-2"
                  />
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {filteredOptions.length === 0 && <p className="text-xs text-gray-400">No nominees match your search.</p>}
                    {filteredOptions.map((o) => (
                      <button
                        key={o.id}
                        onClick={() => setSelectedOption(o.id)}
                        className={`w-full flex items-center gap-3 p-2 rounded-lg border transition text-left ${selectedOption === o.id ? "border-red-500 bg-red-50" : "border-gray-200 hover:border-red-300"}`}
                      >
                        {o.imageUrl ? (
                          <Image src={o.imageUrl} alt={o.name} width={56} height={56} className="h-14 w-14 rounded-full object-cover" />
                        ) : (
                          <div className="h-14 w-14 rounded-full bg-gray-200 flex items-center justify-center text-xs text-gray-500">?</div>
                        )}
                        <div className="flex-1 min-w-0">
                          <div className="font-medium text-sm truncate">{o.name}</div>
                          <div className="text-xs text-gray-400">{o.voteCount.toLocaleString()} votes · KES {(Number(o.totalRevenue || 0) / 100).toLocaleString()}</div>
                        </div>
                        {selectedOption === o.id && <span className="text-red-600 text-lg">✓</span>}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-sm font-medium mb-1">Number of votes</label>
                <input type="number" min={1} max={1000} value={voteCount} onChange={(e) => setVoteCount(Math.max(1, parseInt(e.target.value) || 1))} className="w-full border rounded-lg px-3 py-2" />
              </div>

              <div className="bg-gray-50 rounded-lg p-3 flex justify-between text-sm">
                <span>KES {UNIT_PRICE} × {voteCount} votes</span>
                <span className="font-bold">KES {totalPay.toLocaleString()}</span>
              </div>

              <div>
                <div className="flex gap-4 mb-2 text-sm font-semibold">
                  <span>Payment method</span>
                </div>
                <div className="mb-3 flex flex-wrap gap-4 text-sm">{paymentProviders.map((provider) => <label key={provider}><input type="radio" name="vote-payment" value={provider} checked={paymentMethod === provider} onChange={() => setPaymentMethod(provider)} className="mr-2" />{PAYMENT_PROVIDER_LABELS[provider] || provider}</label>)}</div>
                {providersLoading && <p role="status" className="mb-3 text-xs text-slate-500">Loading available payment methods…</p>}
                {providersError && <p role="alert" className="mb-3 text-xs text-red-600">{providersError}</p>}
                {!providersLoading && !providersError && !paymentProviders.length && <p role="alert" className="mb-3 text-xs text-red-600">No payment methods are currently available.</p>}
                <label className="block text-sm font-medium mb-1">Payment phone number</label>
                <input value={phoneNumber} onChange={(e) => setPhoneNumber(e.target.value)} placeholder="2547XXXXXXXX" className="w-full border rounded-lg px-3 py-2" />
                {userPhone && <p className="text-xs text-green-600 mt-1">✓ Saved: {userPhone}</p>}
              </div>

              <button onClick={handleVoteClick} disabled={voting || providersLoading || !paymentMethod || Boolean(providersError)} className="w-full bg-red-600 hover:bg-red-700 disabled:bg-red-400 text-white font-semibold py-3 rounded-lg transition">
                {voting ? "Processing..." : `Vote now — KES ${totalPay.toLocaleString()}`}
              </button>
            </div>
          ) : (
            <div className="lg:col-span-1 bg-white rounded-2xl shadow p-6 space-y-4">
              <h2 className="font-semibold text-lg">Make your vote count</h2>
              <p className="text-sm text-gray-500">
                {pollState.isEnded ? "Voting has ended. Thank you for participating!" : "Voting is not open right now. Please wait for the event to start."}
              </p>
            </div>
          )}

          {/* LEADERBOARD + CATALOG */}
          <div className="lg:col-span-2 space-y-6">
            {selectedCategory && (
              <div className="bg-white rounded-2xl shadow p-6">
                <h2 className="font-semibold text-lg mb-4">📋 {catalog.find((c) => c.value === selectedCategory)?.label || "Nominees"}</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {filteredOptions.map((item) => (
                    <div key={item.id} className={`p-4 rounded-xl border transition cursor-pointer ${selectedOption === item.id ? "border-red-500 bg-red-50" : "border-gray-200 hover:border-red-300"}`} onClick={() => setSelectedOption(item.id)}>
                      <div className="flex items-start gap-3">
                        <ImageWithFallback src={item.imageUrl} alt={item.name} className="h-14 w-14 rounded-lg object-cover" />
                        <div className="flex-1 min-w-0">
                          <div className="font-medium truncate">{item.name}</div>
                          {item.bio && <div className="text-xs text-gray-500 line-clamp-2">{item.bio}</div>}
                          <div className="flex items-center justify-between mt-2">
                            <span className="text-xs text-gray-400">{item.voteCount.toLocaleString()} votes</span>
                            <div className="flex items-center gap-3">
                              <a href={`/votes/nominees/${encodeURIComponent(item.votingSlug)}`} onClick={(e) => e.stopPropagation()} className="text-xs text-gray-600 hover:text-gray-800">Profile</a>
                              <button onClick={(e) => { e.stopPropagation(); handleShare(item); }} className="text-xs text-red-600 hover:text-red-700">Share voting link</button>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="bg-white rounded-2xl shadow p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-semibold text-lg">🏆 Live Leaderboard</h2>
                <select onChange={(e) => { const url = new URL(window.location.href); url.searchParams.set("category", e.target.value); window.history.pushState({}, "", url); }} className="border rounded px-2 py-1 text-sm">
                  <option value="">All categories</option>
                  {catalog.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                </select>
              </div>

              {loadingCatalog ? (
                <p className="text-gray-400 text-center py-8">Loading nominees...</p>
              ) : leaderboardData?.data?.length === 0 ? (
                <p className="text-gray-400 text-center py-8">Be the first to vote!</p>
              ) : (
                <div className="space-y-3">
                  {leaderboardData?.data?.map((item, idx) => (
                    <div key={item.id} className="flex items-center gap-4 p-3 rounded-lg hover:bg-gray-50 transition">
                      <div className="text-2xl w-10 text-center">{["🥇", "🥈", "🥉"][idx] || `#${idx + 1}`}</div>
                      <div className="flex-1">
                        <div className="font-medium capitalize">{item.name}</div>
                        <div className="text-xs text-gray-400">{item.category.replace(/_/g, " ")}</div>
                        <div className="w-full bg-gray-200 rounded-full h-2 mt-1">
                          <div className="bg-red-500 h-2 rounded-full" style={{ width: `${Math.min(100, (item.voteCount / Math.max(1, leaderboardData?.data?.[0]?.voteCount || 1)) * 100)}%` }} />
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-xl font-bold">{item.voteCount.toLocaleString()}</div>
                        <div className="text-xs text-gray-400">votes</div>
                        <div className="text-xs text-green-600">KES {(Number(item.totalRevenue || 0) / 100).toLocaleString()}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {userVotes.length > 0 && (
              <div className="bg-white rounded-2xl shadow p-6">
                <h3 className="font-semibold mb-3">Your voting history</h3>
                <div className="space-y-2">
                  {userVotes.map((v) => {
                    const state = getPaymentState(v.paymentStatus);
                    return (
                      <div key={v.id} className="flex items-center justify-between p-3 rounded-lg border border-gray-100">
                        <div>
                          <div className="font-medium capitalize">{v.option?.name}</div>
                          <div className="text-xs text-gray-400">{v.option?.category?.replace(/_/g, " ")} · {new Date(v.createdAt).toLocaleDateString()}</div>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className={`px-2 py-1 rounded text-xs font-medium ${state.color}`}>{state.icon} {state.label}</span>
                          <span className="text-sm font-mono">{v.voteCount} vote(s)</span>
                          {v.paymentStatus === "COMPLETED" && (
                            <button onClick={() => handleReVote(v.option?.id, v.option?.name)} className="text-xs px-3 py-1.5 bg-red-50 text-red-700 rounded hover:bg-red-100 transition">
                              Vote Again
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Confirmation Modal */}
      {showConfirm && pendingVote && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-xl font-bold">Confirm Your Vote</h3>
            <div className="bg-gray-50 rounded-lg p-4 space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-gray-500">Nominee</span>
                <span className="font-medium">{categoryList?.options.find((o) => o.id === pendingVote.optionId)?.name || pendingVote.optionId}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-500">Votes</span>
                <span className="font-medium">{pendingVote.voteCount}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-500">Total</span>
                <span className="font-bold">KES {(pendingVote.voteCount * UNIT_PRICE).toLocaleString()}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-500">Phone</span>
                <span className="font-medium">{pendingVote.phone}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-500">Receipt</span>
                <span className="font-mono text-xs">{receiptNumber}</span>
              </div>
            </div>
            <p className="text-xs text-gray-400 text-center">Complete payment using your selected method.</p>
            <div className="flex gap-3">
              <button onClick={() => setShowConfirm(false)} className="flex-1 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition">Cancel</button>
              <PaymentAvailability><button onClick={confirmVote} disabled={voting || providersLoading || !paymentMethod || Boolean(providersError)} className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition disabled:opacity-50">
                {voting ? "Processing..." : "Confirm & Pay"}
              </button></PaymentAvailability>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
