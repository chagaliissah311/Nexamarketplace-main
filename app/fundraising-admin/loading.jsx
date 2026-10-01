export default function FundraisingAdminLoading() {
  return <main className="min-h-screen bg-[#f7f8f4] px-4 py-8" role="status" aria-busy="true" aria-label="Loading fundraising administration">
    <div className="mx-auto max-w-6xl animate-pulse space-y-5">
      <div className="h-8 w-64 rounded bg-slate-200" />
      <div className="h-10 w-full max-w-xl rounded bg-slate-100" />
      <div className="h-48 rounded border border-slate-200 bg-white" />
      <span className="sr-only">Loading fundraising administration</span>
    </div>
  </main>;
}
