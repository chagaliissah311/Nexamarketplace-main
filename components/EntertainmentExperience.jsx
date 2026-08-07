'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CalendarDaysIcon, TicketIcon, SparklesIcon, UsersIcon } from 'lucide-react';

export default function EntertainmentExperience({ creatorId }) {
  const [comments, setComments] = useState([]);
  const [updates, setUpdates] = useState([]);
  const [bundles, setBundles] = useState([]);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const [commentsRes, updatesRes, bundlesRes] = await Promise.all([
          fetch(`/api/community?targetType=CREATOR&targetId=${creatorId || 'default'}`),
          fetch(`/api/creator-updates?creatorId=${creatorId || 'default'}`),
          fetch('/api/bundles'),
        ]);

        const commentsData = await commentsRes.json();
        const updatesData = await updatesRes.json();
        const bundlesData = await bundlesRes.json();

        setComments(commentsData.comments || []);
        setUpdates(updatesData.updates || []);
        setBundles(bundlesData.bundles || []);
      } finally {
        setLoading(false);
      }
    }

    load();
  }, [creatorId]);

  async function submitComment(event) {
    event.preventDefault();
    if (!message.trim()) return;

    const response = await fetch('/api/community', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetType: 'CREATOR', targetId: creatorId || 'default', body: message }),
    });

    if (response.ok) {
      setMessage('');
      const data = await response.json();
      setComments((prev) => [data.comment, ...prev]);
    }
  }

  if (loading) return <div className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-500">Loading community content…</div>;

  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2">
          <SparklesIcon className="text-amber-600" size={18} />
          <h3 className="text-lg font-semibold text-slate-800">Creator updates</h3>
        </div>
        <div className="mt-3 space-y-3">
          {updates.length ? updates.map((update) => (
            <div key={update.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <p className="font-semibold text-slate-800">{update.title}</p>
              <p className="mt-1 text-sm text-slate-600">{update.body}</p>
            </div>
          )) : <p className="text-sm text-slate-500">No updates yet.</p>}
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2">
          <UsersIcon className="text-violet-600" size={18} />
          <h3 className="text-lg font-semibold text-slate-800">Community chat</h3>
        </div>
        <form onSubmit={submitComment} className="mt-3 flex gap-2">
          <input value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Share a thought with fans" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <button type="submit" className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white">Post</button>
        </form>
        <div className="mt-3 space-y-2">
          {comments.length ? comments.map((comment) => (
            <div key={comment.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600">
              <p className="font-medium text-slate-800">{comment.user?.firstName || 'Fan'} {comment.user?.lastName || ''}</p>
              <p className="mt-1">{comment.body}</p>
            </div>
          )) : <p className="text-sm text-slate-500">Be the first to join the conversation.</p>}
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2">
          <TicketIcon className="text-emerald-600" size={18} />
          <h3 className="text-lg font-semibold text-slate-800">Bundles and drops</h3>
        </div>
        <div className="mt-3 space-y-3">
          {bundles.length ? bundles.map((bundle) => (
            <div key={bundle.id} className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div>
                <p className="font-semibold text-slate-800">{bundle.name}</p>
                <p className="text-sm text-slate-500">{bundle.description || 'Limited-time bundle'}</p>
              </div>
              <Link href="/shop" className="rounded-lg bg-emerald-600 px-3 py-2 text-sm font-medium text-white">View</Link>
            </div>
          )) : <p className="text-sm text-slate-500">No bundles available right now.</p>}
        </div>
      </section>
    </div>
  );
}
