import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getInstitutionCourseBySlug, getInstitutionCourseParams } from '@/modules/education/index.js'
import { createShareMetadata } from '@/lib/shareMetadata'

export const dynamic = 'force-dynamic'

export async function generateStaticParams() {
  return getInstitutionCourseParams()
}

export async function generateMetadata({ params }) {
  const { slug, course } = await params
  const courseItem = await getInstitutionCourseBySlug(slug, course)
  const path = `/education/institution/${encodeURIComponent(slug)}/courses/${encodeURIComponent(course)}`

  if (!courseItem) {
    return createShareMetadata({
      title: 'Course not found | NexaAfriqa Education',
      description: 'This education course is unavailable.',
      path,
    })
  }

  return createShareMetadata({
    title: `${courseItem.title} | NexaAfriqa Education`,
    description: courseItem.description || `Explore ${courseItem.title} and its available study materials.`,
    path,
    type: 'article',
  })
}

export default async function InstitutionCoursePage({ params }) {
  const { slug, course } = await params
  const courseItem = await getInstitutionCourseBySlug(slug, course)
  if (!courseItem) return notFound()

  const units = courseItem.units || []

  return (
    <div className="max-w-5xl mx-auto px-4 py-16">
      <div className="rounded-3xl border border-slate-200 bg-white p-10 shadow-sm">
        <Link href={`/education/institution/${slug}/courses`} className="text-sm font-semibold text-violet-600 hover:text-violet-500">
          ← Back to courses
        </Link>
        <h1 className="mt-4 text-4xl font-semibold text-slate-900">{courseItem.title}</h1>
        <p className="mt-3 text-slate-600">{courseItem.description}</p>

        <div className="mt-8 grid gap-4">
          {units.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6">
              <p className="font-semibold text-slate-900">No materials available yet.</p>
            </div>
          ) : (
            units.map((unit) => (
              <Link
                key={unit.slug}
                href={`/education/institution/${slug}/courses/${course}/units/${unit.slug}`}
                className="rounded-2xl border border-slate-200 bg-slate-50 p-6 transition hover:bg-violet-50"
              >
                <p className="font-semibold text-slate-900">{unit.title}</p>
                <p className="mt-2 text-sm text-slate-600">{unit.description}</p>
              </Link>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
