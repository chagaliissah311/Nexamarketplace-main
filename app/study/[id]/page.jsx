import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getContributionById } from '@/services/contributor.service'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }) {
  const { id } = await params
  const contribution = await getContributionById(id)
  if (!contribution) {
    return { title: 'Material not found' }
  }
  return {
    title: `${contribution.title} - Study Hub`,
    description: contribution.description || contribution.title,
  }
}

export default async function StudyMaterialPage({ params }) {
  const { id } = await params
  const contribution = await getContributionById(id)
  if (!contribution) return notFound()

  // Use API endpoint to download/view, which redirects to public R2 URL
  const downloadUrl = `/api/contributor/downloads/${id}`

  return (
    <div className="max-w-5xl mx-auto px-4 py-16">
      <div className="rounded-3xl border border-slate-200 bg-white p-10 shadow-sm">
        <Link href="/study" className="text-sm font-semibold text-violet-600 hover:text-violet-500">
          ← Back to Study Hub
        </Link>
        <h1 className="mt-4 text-4xl font-semibold text-slate-900">{contribution.title}</h1>
        <p className="mt-3 text-slate-600">{contribution.description}</p>

        <div className="mt-6 flex flex-wrap items-center gap-3 text-xs text-slate-500">
          <span>{contribution.contributor?.name}</span>
          <span className="rounded-full bg-slate-100 px-3 py-1">{contribution.institution}</span>
          {contribution.courseCode && (
            <span className="rounded-full bg-indigo-50 px-3 py-1 text-indigo-700">{contribution.courseCode}</span>
          )}
          <span className="rounded-full bg-slate-100 px-3 py-1">{contribution.downloads} downloads</span>
          <span>v{contribution.currentVersion}</span>
        </div>

        <div className="mt-8 space-y-6 text-slate-700">
          <div className="rounded-3xl border border-slate-200 bg-slate-50 p-6">
            <p className="font-semibold text-slate-900">Material summary</p>
            <p className="mt-3 text-slate-600">{contribution.description || 'No summary provided for this material.'}</p>
          </div>
          {contribution.fileUrl ? (
            <div className="space-y-4">
              <iframe
                src={downloadUrl}
                title={`${contribution.title} PDF`}
                className="h-[70vh] w-full rounded-2xl border border-slate-200"
              />
              <div className="flex flex-wrap gap-3">
                <a
                  href={downloadUrl}
                  download={`${contribution.title}.pdf`}
                  className="inline-flex items-center justify-center rounded-full bg-violet-600 px-6 py-3 text-sm font-semibold text-white hover:bg-violet-500"
                >
                  Download PDF
                </a>
                <a
                  href={downloadUrl}
                  className="inline-flex items-center justify-center rounded-full border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50"
                  target="_blank"
                  rel="noreferrer noopener"
                >
                  Open in browser
                </a>
              </div>
            </div>
          ) : (
            <p className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-600">
              No PDF has been uploaded for this material yet.
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
