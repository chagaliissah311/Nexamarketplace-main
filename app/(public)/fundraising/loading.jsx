export default function FundraisingDiscoverLoading() {
  return (
    <main className="min-h-screen bg-[#f7f8f4]" aria-label="Loading fundraisers" aria-busy="true">
      <div className="border-b border-slate-200 bg-emerald-50/70">
        <div className="mx-auto max-w-7xl animate-pulse px-4 py-12 lg:px-8">
          <div className="h-3 w-40 rounded bg-emerald-100" />
          <div className="mt-4 h-9 max-w-lg rounded bg-slate-200" />
          <div className="mt-3 h-4 max-w-md rounded bg-slate-200" />
          <div className="mt-8 h-12 max-w-3xl rounded-xl bg-white" />
          <div className="mt-5 flex gap-2">{[1, 2, 3, 4].map((item) => <div key={item} className="h-10 w-28 shrink-0 rounded-full bg-white" />)}</div>
        </div>
      </div>
      <div className="mx-auto grid max-w-7xl animate-pulse gap-4 px-4 py-10 sm:grid-cols-2 lg:grid-cols-4 lg:px-8">
        {[1, 2, 3, 4, 5, 6, 7, 8].map((item) => <div key={item} className="overflow-hidden rounded-2xl border border-slate-200 bg-white"><div className="aspect-[16/10] bg-slate-200" /><div className="space-y-3 p-5"><div className="h-5 rounded bg-slate-200" /><div className="h-4 rounded bg-slate-100" /><div className="mt-5 h-2 rounded bg-emerald-100" /></div></div>)}
      </div>
    </main>
  );
}