import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getContributionById } from '@/modules/contributions/index.js'
import { findCourseUnitStudyMaterial } from '@/modules/education'
import StudyPaymentButton from '@/components/StudyPaymentButton'
import { createShareMetadata } from '@/lib/shareMetadata'

export const dynamic = 'force-dynamic'

async function getStudyMaterial(id) {
  if (id.startsWith('contribution-')) {
    const contribution = await getContributionById(id.slice('contribution-'.length))
    if (!contribution || contribution.status !== 'APPROVED' || contribution.isArchived) return null
    return {
      ...contribution,
      id: contribution.id,
      source: 'contribution',
      // All contributor PDFs require the fixed study-material access fee.
      fileUrl: null,
    }
  }

  if (id.startsWith('courseunit-')) {
    const unit = await findCourseUnitStudyMaterial(id.slice('courseunit-'.length))
    if (!unit) return null
    return {
      id: unit.id,
      source: 'courseunit',
      title: unit.title,
      description: unit.description,
      fileUrl: unit.pdfUrl,
      courseCode: unit.course.title,
      institution: unit.course.institution.name,
      downloads: 0,
      currentVersion: 1,
      contributor: null,
      price: 10,
    }
  }

  return null
}

export async function generateMetadata({ params }) {
  const { id } = await params
  const material = await getStudyMaterial(id)
  if (!material) {
    return createShareMetadata({
      title: 'Material not found | NexaAfriqa Study Hub',
      description: 'This study resource is unavailable.',
      path: `/study/${encodeURIComponent(id)}`,
    })
  }
  return createShareMetadata({
    title: `${material.title} - Study Hub`,
    description: material.description || material.title,
    path: `/study/${encodeURIComponent(id)}`,
  })
}

export default async function StudyMaterialPage({ params }) {
  const { id } = await params
  const material = await getStudyMaterial(id)
  if (!material) return notFound()

  const downloadUrl = material.source === 'contribution'
    ? `/api/contributor/downloads/${material.id}`
    : `/api/study/course-units/${material.id}/download`

  return (
    <div className="max-w-5xl mx-auto px-4 py-16">
      <div className="rounded-3xl border border-slate-200 bg-white p-10 shadow-sm">
        <Link href="/study" className="text-sm font-semibold text-violet-600 hover:text-violet-500">
          ← Back to Study Hub
        </Link>
        <h1 className="mt-4 text-4xl font-semibold text-slate-900">{material.title}</h1>
        <p className="mt-3 text-slate-600">{material.description}</p>

        <div className="mt-6 flex flex-wrap items-center gap-3 text-xs text-slate-500">
          {material.contributor?.name && <span>{material.contributor.name}</span>}
          {material.institution && <span className="rounded-full bg-slate-100 px-3 py-1">{material.institution}</span>}
          {material.courseCode && (
            <span className="rounded-full bg-indigo-50 px-3 py-1 text-indigo-700">{material.courseCode}</span>
          )}
          <span className="rounded-full bg-slate-100 px-3 py-1">{material.downloads} downloads</span>
          <span>v{material.currentVersion}</span>
        </div>

        <div className="mt-8 space-y-6 text-slate-700">
          <div className="rounded-3xl border border-slate-200 bg-slate-50 p-6">
            <p className="font-semibold text-slate-900">Material summary</p>
            <p className="mt-3 text-slate-600">{material.description || 'No summary provided for this material.'}</p>
          </div>
          {material.fileUrl ? (
            <div className="space-y-4">
              <iframe
                src={downloadUrl}
                title={`${material.title} PDF`}
                className="h-[70vh] w-full rounded-2xl border border-slate-200"
              />
              <div className="flex flex-wrap gap-3">
                <a
                  href={downloadUrl}
                  download={`${material.title}.pdf`}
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
            material.source === 'contribution'
              ? <StudyPaymentButton contributionId={material.id} price={material.price} />
              : <p className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-600">No PDF has been uploaded for this material yet.</p>
          )}
        </div>
      </div>
    </div>
  )
}
