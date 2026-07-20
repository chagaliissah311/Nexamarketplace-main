import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getInstitutionBySlug } from '@/lib/educationInstitutions'

function normalizeDoc(docName) {
  return docName.toLowerCase().replace(/-/g, ' ')
}

export default function InstitutionDocumentPage({ params }) {
  const institution = getInstitutionBySlug(params.slug)
  if (!institution) {
    notFound()
  }

  const documentName = normalizeDoc(params.doc)
  const documentExists = institution.documents.some((doc) => doc.toLowerCase() === documentName)
  if (!documentExists) {
    notFound()
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-16">
      <div className="rounded-3xl border border-slate-200 bg-white p-10 shadow-sm">
        <Link href="/education/listing" className="text-sm font-semibold text-violet-600 hover:text-violet-500">
          ← Back to institution listings
        </Link>
        <h1 className="mt-4 text-4xl font-semibold text-slate-900">{institution.name}</h1>
        <p className="mt-3 text-slate-600">Document: {documentName}</p>
        <div className="mt-8 space-y-6 text-slate-700">
          <p>
            This page contains the latest details for <strong>{institution.name}</strong>. You can access the institutions document content, download guides, or follow up with the school for admissions and course details.
          </p>
          <div className="rounded-3xl border border-slate-200 bg-slate-50 p-6">
            <p className="font-semibold text-slate-900">Document summary</p>
            <p className="mt-3 text-slate-600">
              {`Here is an overview of the ${documentName} document. It includes the key information a student or parent would need to move forward with applications and learning pathways at ${institution.name}.`}
            </p>
          </div>
          <button className="inline-flex items-center justify-center rounded-full bg-violet-600 px-6 py-3 text-sm font-semibold text-white hover:bg-violet-500">
            Download document
          </button>
        </div>
      </div>
    </div>
  )
}
