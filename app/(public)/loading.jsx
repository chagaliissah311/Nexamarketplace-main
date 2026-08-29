export default function PublicLoading() {
  return (
    <main className="mx-auto max-w-7xl animate-pulse px-6 py-10" aria-label="Loading marketplace">
      <div className="h-[420px] rounded-3xl bg-slate-200" />
      <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => <div key={index} className="h-44 rounded-2xl bg-slate-100" />)}
      </div>
      <div className="mt-16 h-8 w-64 rounded bg-slate-200" />
      <div className="mt-6 grid grid-cols-2 gap-5 lg:grid-cols-4">
        {Array.from({ length: 8 }).map((_, index) => <div key={index} className="h-64 rounded-2xl bg-slate-100" />)}
      </div>
    </main>
  );
}
