import Link from 'next/link'
import { notFound } from 'next/navigation'
import {
  getInstitutionCourseUnitBySlug,
  getInstitutionCourseUnitParams,
} from '@/lib/educationPrisma'

export async function generateStaticParams() {
  return getInstitutionCourseUnitParams()
}

export default async function CourseUnitPage({ params }) {
  const unit = await getInstitutionCourseUnitBySlug(params.slug, params.course, params.unit)
  if (!unit) {
    notFound()
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-16">
      <div className="rounded-3xl border border-slate-200 bg-white p-10 shadow-sm">
        <Link href={`/education/institution/${params.slug}/courses/${params.course}`} className="text-sm font-semibold text-violet-600 hover:text-violet-500">
          ← Back to course materials
        </Link>
        <h1 className="mt-4 text-4xl font-semibold text-slate-900">{unit.title}</h1>
        <p className="mt-3 text-slate-600">{unit.description}</p>
        <div className="mt-8 space-y-6 text-slate-700">
          <div className="rounded-3xl border border-slate-200 bg-slate-50 p-6">
            <p className="font-semibold text-slate-900">Course material summary</p>
            <p className="mt-3 text-slate-600">{unit.description}</p>
          </div>
          {unit.pdfUrl ? (
            <div className="space-y-4">
              <iframe
                src={unit.pdfUrl}
                title={`${unit.title} PDF`}
                className="h-[70vh] w-full rounded-2xl border border-slate-200"
              />
              <div className="flex flex-wrap gap-3">
                <a
                  href={unit.pdfUrl}
                  download
                  className="inline-flex items-center justify-center rounded-full bg-violet-600 px-6 py-3 text-sm font-semibold text-white hover:bg-violet-500"
                  target="_blank"
                  rel="noreferrer noopener"
                >
                  Download PDF
                </a>
                <a
                  href={unit.pdfUrl}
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
