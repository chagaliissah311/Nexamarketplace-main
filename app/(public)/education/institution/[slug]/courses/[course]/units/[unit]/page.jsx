import Link from 'next/link'
import { notFound } from 'next/navigation'
import {
  getInstitutionCourseUnitBySlug,
  getInstitutionCourseUnitParams,
} from '@/modules/education/index.js'
import {
  getInstitutionCourseUnitBySlug as getStaticUnitBySlug,
  getInstitutionCourseUnitParams as getStaticUnitParams,
} from '@/lib/educationInstitutions'
import { buildPdfProxyUrl } from '@/lib/pdfProxy'
import { createShareMetadata } from '@/lib/shareMetadata'

export const dynamic = 'force-dynamic'

export async function generateStaticParams() {
  try {
    return await getInstitutionCourseUnitParams()
  } catch {
    return getStaticUnitParams()
  }
}

export async function generateMetadata({ params }) {
  const { slug, course, unit } = await params
  const path = `/education/institution/${encodeURIComponent(slug)}/courses/${encodeURIComponent(course)}/units/${encodeURIComponent(unit)}`
  const unitItem = await getInstitutionCourseUnitBySlug(slug, course, unit).catch(() => null)
  const content = unitItem || getStaticUnitBySlug(slug, course, unit)

  if (!content) {
    return createShareMetadata({
      title: 'Course material not found | NexaAfriqa Education',
      description: 'This course material is unavailable.',
      path,
    })
  }

  return createShareMetadata({
    title: `${content.title} | NexaAfriqa Education`,
    description: content.description || `Study ${content.title} with NexaAfriqa Education.`,
    path,
    type: 'article',
  })
}

export default async function CourseUnitPage({ params }) {
  const { slug, course, unit } = await params
  const unitItem = await getInstitutionCourseUnitBySlug(slug, course, unit).catch(() => null)
  if (!unitItem) {
    const staticUnit = getStaticUnitBySlug(slug, course, unit)
    if (!staticUnit) return notFound()
    const staticPdfPreviewUrl = staticUnit.pdfUrl ? buildPdfProxyUrl(staticUnit.pdfUrl, staticUnit.title, false) : null
    const staticPdfDownloadUrl = staticUnit.pdfUrl ? buildPdfProxyUrl(staticUnit.pdfUrl, staticUnit.title, true) : null
    return (
      <div className="max-w-5xl mx-auto px-4 py-16">
        <div className="rounded-3xl border border-slate-200 bg-white p-10 shadow-sm">
          <Link href={`/education/institution/${slug}/courses/${course}`} className="text-sm font-semibold text-violet-600 hover:text-violet-500">
            ← Back to course materials
          </Link>
          <h1 className="mt-4 text-4xl font-semibold text-slate-900">{staticUnit.title}</h1>
          <p className="mt-3 text-slate-600">{staticUnit.description}</p>
          <div className="mt-8 space-y-6 text-slate-700">
            <div className="rounded-3xl border border-slate-200 bg-slate-50 p-6">
              <p className="font-semibold text-slate-900">Course material summary</p>
              <p className="mt-3 text-slate-600">{staticUnit.description}</p>
            </div>
            {staticUnit.pdfUrl ? (
              <div className="space-y-4">
                <iframe
                  src={staticPdfPreviewUrl}
                  title={`${staticUnit.title} PDF`}
                  className="h-[70vh] w-full rounded-2xl border border-slate-200"
                />
                <div className="flex flex-wrap gap-3">
                  <a
                    href={staticPdfDownloadUrl}
                    download
                    className="inline-flex items-center justify-center rounded-full bg-violet-600 px-6 py-3 text-sm font-semibold text-white hover:bg-violet-500"
                    target="_blank"
                    rel="noreferrer noopener"
                  >
                    Download PDF
                  </a>
                  <a
                    href={staticPdfPreviewUrl}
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
                No PDF has been uploaded for this unit yet.
              </p>
            )}
          </div>
        </div>
      </div>
    )
  }

  const dynamicPdfPreviewUrl = unitItem?.pdfUrl ? buildPdfProxyUrl(unitItem.pdfUrl, unitItem.title, false) : null
  const dynamicPdfDownloadUrl = unitItem?.pdfUrl ? buildPdfProxyUrl(unitItem.pdfUrl, unitItem.title, true) : null

  return (
    <div className="max-w-5xl mx-auto px-4 py-16">
      <div className="rounded-3xl border border-slate-200 bg-white p-10 shadow-sm">
        <Link href={`/education/institution/${slug}/courses/${course}`} className="text-sm font-semibold text-violet-600 hover:text-violet-500">
          ← Back to course materials
        </Link>
        <h1 className="mt-4 text-4xl font-semibold text-slate-900">{unitItem.title}</h1>
        <p className="mt-3 text-slate-600">{unitItem.description}</p>
        <div className="mt-8 space-y-6 text-slate-700">
          <div className="rounded-3xl border border-slate-200 bg-slate-50 p-6">
            <p className="font-semibold text-slate-900">Course material summary</p>
            <p className="mt-3 text-slate-600">{unitItem.description}</p>
          </div>
          {unitItem.pdfUrl ? (
            <div className="space-y-4">
              <iframe
                src={dynamicPdfPreviewUrl}
                title={`${unitItem.title} PDF`}
                className="h-[70vh] w-full rounded-2xl border border-slate-200"
              />
              <div className="flex flex-wrap gap-3">
                <a
                  href={dynamicPdfDownloadUrl}
                  download
                  className="inline-flex items-center justify-center rounded-full bg-violet-600 px-6 py-3 text-sm font-semibold text-white hover:bg-violet-500"
                  target="_blank"
                  rel="noreferrer noopener"
                >
                  Download PDF
                </a>
                <a
                  href={dynamicPdfPreviewUrl}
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
              No PDF has been uploaded for this unit yet.
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
