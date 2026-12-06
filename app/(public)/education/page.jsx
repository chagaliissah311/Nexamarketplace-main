import Image from 'next/image'
import Link from 'next/link'
import { getEducationInstitutions } from '@/modules/education/index.js'
import { educationInstitutions as staticEducationInstitutions } from '@/lib/educationInstitutions'
import { createShareMetadata } from '@/lib/shareMetadata'

export const metadata = createShareMetadata({
  title: 'Education - NexaAfriqa',
  description: 'Education vertical for courses, institutions, and training.',
  path: '/education',
})

export default async function EducationPage() {
  let educationInstitutions = []
  try {
    educationInstitutions = await getEducationInstitutions()
  } catch {
    educationInstitutions = staticEducationInstitutions.map((institution) => ({
      id: `static-${institution.slug}`,
      slug: institution.slug,
      name: institution.name,
      description: institution.description,
    }))
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-16">
      <div className="mb-10">
        <h1 className="text-4xl font-semibold">Education</h1>
        <p className="mt-3 text-slate-600">
          Find colleges and universities, compare institutions, and view documentation for admission and programmes.
        </p>
        <div className="mt-4">
          <Link href="/join-contributor" className="inline-flex items-center gap-2 bg-indigo-600 text-white px-5 py-2.5 rounded-full text-sm font-semibold hover:bg-indigo-500 transition">
            Contribute Materials
          </Link>
        </div>
      </div>

      <div className="grid gap-8 md:grid-cols-2">
        {educationInstitutions.map((institution) => (
          <article key={institution.slug} className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-xl">
            <div className="relative h-64 overflow-hidden bg-slate-100">
              <Image
                src={institution.image?.src || institution.image}
                alt={institution.name}
                width={1200}
                height={800}
                unoptimized
                className="h-full w-full object-cover"
              />
            </div>
            <div className="p-6">
              <p className="text-sm uppercase tracking-[0.35em] text-violet-600 font-semibold">{institution.type}</p>
              <h2 className="mt-3 text-2xl font-semibold text-slate-900">{institution.name}</h2>
              <p className="mt-3 text-slate-600">{institution.description}</p>
              <div className="mt-5 flex flex-wrap gap-3">
                <span className="rounded-full bg-slate-100 px-4 py-2 text-sm text-slate-700">{institution.location}</span>
                <span className="rounded-full bg-slate-100 px-4 py-2 text-sm text-slate-700">Established {institution.established}</span>
              </div>
              <Link href={`/education/listing`} className="mt-6 inline-flex items-center justify-center rounded-full bg-violet-600 px-5 py-3 text-sm font-semibold text-white hover:bg-violet-500">
                Find Schools
              </Link>
            </div>
          </article>
        ))}
      </div>
    </div>
  )
}
