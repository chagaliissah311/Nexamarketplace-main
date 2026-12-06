import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getInstitutionBySlug, getInstitutionSlugs } from '@/modules/education/index.js'
import { createShareMetadata } from '@/lib/shareMetadata'

export const dynamic = 'force-dynamic'

export async function generateStaticParams() {
  return getInstitutionSlugs()
}

export async function generateMetadata({ params }) {
  const { slug } = await params
  const institution = await getInstitutionBySlug(slug)
  if (!institution) {
    return createShareMetadata({
      title: 'Institution not found | NexaAfriqa Education',
      description: 'This education institution is unavailable.',
      path: `/education/institution/${encodeURIComponent(slug)}`,
    })
  }

  return createShareMetadata({
    title: `${institution.name} - Documents`,
    description: `View documents and details for ${institution.name}`,
    path: `/education/institution/${encodeURIComponent(slug)}`,
    image: institution.image?.src || institution.image,
  })
}

export default async function InstitutionPage({ params }) {
  const { slug } = await params
  const institution = await getInstitutionBySlug(slug)
  if (!institution) {
    notFound()
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-16">
      <div className="grid gap-10 lg:grid-cols-[2fr_1fr]">
        <div>
          <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
            <div className="relative h-96 bg-slate-100">
              {institution.image ? (
                <Image src={institution.image?.src || institution.image} alt={institution.name} fill className="object-cover" />
              ) : (
                <div className="flex h-full items-center justify-center bg-gradient-to-br from-violet-100 to-indigo-200 text-center text-2xl font-semibold text-indigo-900">
                  {institution.name}
                </div>
              )}
            </div>
            <div className="p-8">
              <p className="text-sm uppercase tracking-[0.35em] text-violet-600 font-semibold">{institution.type}</p>
              <h1 className="mt-3 text-4xl font-semibold text-slate-900">{institution.name}</h1>
              <p className="mt-4 text-slate-600">{institution.description}</p>
              <div className="mt-6 flex flex-wrap gap-4 text-sm text-slate-700">
                <span className="rounded-full bg-slate-100 px-4 py-2">Location: {institution.location}</span>
                <span className="rounded-full bg-slate-100 px-4 py-2">Established: {institution.established}</span>
              </div>
            </div>
          </div>

          <div className="mt-10 rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
            <h2 className="text-2xl font-semibold text-slate-900">Institution Documents</h2>
            <p className="mt-2 text-slate-600">Click the document to view details or download the latest guide.</p>
            <div className="mt-6 space-y-4">
              {(institution.documents || []).map((document) => (
                <Link
                  key={document.slug}
                  href={`/education/institution/${institution.slug}/documents/${document.slug}`}
                  className="block rounded-3xl border border-slate-200 bg-slate-50 px-6 py-5 text-slate-800 transition hover:bg-violet-50"
                >
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <p className="font-semibold">{document.title}</p>
                      <p className="mt-1 text-sm text-slate-600">{document.source === 'contributor' ? 'Verified contributor material' : 'Institution detail and document access'}</p>
                    </div>
                    <span className="rounded-full bg-violet-600 px-4 py-2 text-sm font-semibold text-white">View</span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </div>

        <aside className="space-y-6">
          <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
            <h2 className="text-xl font-semibold text-slate-900">Quick facts</h2>
            <ul className="mt-4 space-y-3 text-slate-700">
              <li>• {institution.name} is known for its strong academic reputation.</li>
              <li>• Ideal for students seeking quality education in Eldoret.</li>
              <li>• Document access is available for admission and courses.</li>
            </ul>
          </div>
          <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
            <h2 className="text-xl font-semibold text-slate-900">What to expect</h2>
            <p className="mt-4 text-slate-600">
              You can review admission requirements, course guides, campus services, and other supporting documents for this institution.
            </p>
          </div>
        </aside>
      </div>
    </div>
  )
}
