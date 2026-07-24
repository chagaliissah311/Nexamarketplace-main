import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getInstitutionBySlug, getInstitutionSlugs } from '@/lib/educationPrisma'
import { getInstitutionBySlug as getStaticInstitutionBySlug, getInstitutionSlugs as getStaticInstitutionSlugs } from '@/lib/educationInstitutions'

export const dynamic = 'force-dynamic'

export async function generateStaticParams() {
  try {
    return await getInstitutionSlugs()
  } catch {
    return getStaticInstitutionSlugs()
  }
}

export default async function InstitutionCoursesPage({ params }) {
  const { slug } = await params
  let institution = await getInstitutionBySlug(slug).catch(() => null)
  if (!institution) {
    institution = getStaticInstitutionBySlug(slug)
  }
  if (!institution) return notFound()

  const courses = institution.courses || []

  return (
    <div className="max-w-5xl mx-auto px-4 py-16">
      <div className="rounded-3xl border border-slate-200 bg-white p-10 shadow-sm">
        <Link href="/education/listing" className="text-sm font-semibold text-violet-600 hover:text-violet-500">
          ← Back to institution listings
        </Link>
        <h1 className="mt-4 text-4xl font-semibold text-slate-900">{institution.name}</h1>
        <p className="mt-3 text-slate-600">Available courses and faculties</p>

        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {courses.map((course) => (
            <Link
              key={course.slug}
              href={`/education/institution/${institution.slug}/courses/${course.slug}`}
              className="rounded-2xl border border-slate-200 bg-slate-50 p-6 transition hover:bg-violet-50"
            >
              <p className="font-semibold text-slate-900">{course.title}</p>
              <p className="mt-2 text-sm text-slate-600">{course.description}</p>
            </Link>
          ))}
        </div>
      </div>
    </div>
  )
}
