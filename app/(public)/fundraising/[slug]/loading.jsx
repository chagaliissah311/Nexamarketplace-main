export default function PublicCampaignLoading() {
  return (
    <main className="min-h-screen bg-[#f7f8f4]" aria-label="Loading campaign" aria-busy="true">
      <div className="mx-auto max-w-7xl animate-pulse px-4 py-8 lg:px-8">
        <div className="h-4 w-36 rounded bg-slate-200" />
        <div className="mt-5 overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="aspect-[16/8] max-h-[560px] min-h-56 bg-slate-200" />
          <div className="space-y-4 p-6 sm:p-8"><div className="h-4 w-44 rounded bg-emerald-100" /><div className="h-9 max-w-2xl rounded bg-slate-200" /><div className="h-4 max-w-3xl rounded bg-slate-100" /></div>
        </div>
        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="space-y-5"><div className="h-72 rounded-2xl border border-slate-200 bg-white" /><div className="h-28 rounded-2xl border border-slate-200 bg-white" /></div>
          <div className="space-y-5"><div className="h-52 rounded-2xl border border-slate-200 bg-white" /><div className="h-80 rounded-2xl border border-slate-200 bg-white" /></div>
        </div>
      </div>
    </main>
  );
}