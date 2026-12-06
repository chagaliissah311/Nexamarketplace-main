import Link from 'next/link'
import Image from 'next/image'
import { educationInstitutions } from '@/lib/educationInstitutions'
import { createShareMetadata } from '@/lib/shareMetadata'

export const metadata = createShareMetadata({
  title: 'Education Institutions - NexaAfrica',
  description: 'Browse education institutions and view documents for each institution.',
  path: '/education/listing',
})

export default function EducationListingPage() {
  return (
    <div className="max-w-7xl mx-auto px-4 py-16">
      <div className="mb-12 text-center">
        <p className="text-sm uppercase tracking-[0.35em] text-violet-600 font-semibold mb-2">Education Listings</p>
        <h1 className="text-4xl sm:text-5xl font-semibold">Find the right institution</h1>
        <p className="mx-auto mt-4 max-w-2xl text-slate-600">
          Explore university and college options in Eldoret, with details, images, and document access for each institution.
        </p>
      </div>

      <div className="grid gap-8 md:grid-cols-2">
        {educationInstitutions.map((institution) => {
          const institutionHref =
            institution.slug === 'university-of-eldoret'
              ? `/education/institution/${institution.slug}/courses`
              : `/education/institution/${institution.slug}`

          return (
            <article key={institution.slug} className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-xl">
            <div className="relative h-72 overflow-hidden bg-slate-100">
              <Image src={institution.image} alt={institution.name} fill className="object-cover" />
            </div>
            <div className="p-8">
              <p className="text-sm font-semibold uppercase tracking-[0.35em] text-violet-600">{institution.type}</p>
              <h2 className="mt-3 text-2xl font-semibold text-slate-900">{institution.name}</h2>
              <p className="mt-3 text-slate-600">{institution.description}</p>
              <div className="mt-5 grid gap-2 text-sm text-slate-700">
                <p><strong>Location:</strong> {institution.location}</p>
                <p><strong>Established:</strong> {institution.established}</p>
              </div>
              <div className="mt-5 flex flex-wrap gap-3">
                {institution.highlights.map((highlight) => (
                  <span key={highlight} className="rounded-full bg-violet-50 px-4 py-2 text-xs font-medium text-violet-700">
                    {highlight}
                  </span>
                ))}
              </div>
              <div className="mt-8">
                <Link href={institutionHref} className="inline-flex items-center justify-center rounded-full bg-violet-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-violet-500">
                  View Documents
                </Link>
              </div>
            </div>
            </article>
          )
        })}
      </div>
    </div>
  )
}
