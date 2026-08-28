import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getInstitutionDocumentBySlug, getInstitutionDocumentParams } from '@/modules/education/index.js'
import {
  getInstitutionDocumentBySlug as getStaticDocumentBySlug,
  getInstitutionDocumentParams as getStaticDocumentParams,
} from '@/lib/educationInstitutions'
import { buildPdfProxyUrl } from '@/lib/pdfProxy'

export const dynamic = 'force-dynamic'

export async function generateStaticParams() {
  try {
    return await getInstitutionDocumentParams()
  } catch {
    return getStaticDocumentParams()
  }
}

export default async function InstitutionDocumentPage({ params }) {
  const { slug, doc } = await params
  const documentItem = await getInstitutionDocumentBySlug(slug, doc).catch(() => null)
  if (!documentItem) {
    const staticDoc = getStaticDocumentBySlug(slug, doc)
    if (!staticDoc) return notFound()
    const staticPdfUrl = staticDoc.pdfUrl ? buildPdfProxyUrl(staticDoc.pdfUrl, staticDoc.title, false) : null
    return (
      <div className="max-w-5xl mx-auto px-4 py-16">
        <div className="rounded-3xl border border-slate-200 bg-white p-10 shadow-sm">
          <Link href="/education/listing" className="text-sm font-semibold text-violet-600 hover:text-violet-500">
            ← Back to institution listings
          </Link>
          <h1 className="mt-4 text-4xl font-semibold text-slate-900">{slug}</h1>
          <p className="mt-3 text-slate-600">Document: {staticDoc.title}</p>
          <div className="mt-8 space-y-6 text-slate-700">
            <p>{staticDoc.description}</p>
            <a
              href={staticPdfUrl}
              className="inline-flex items-center justify-center rounded-full bg-violet-600 px-6 py-3 text-sm font-semibold text-white hover:bg-violet-500"
              target="_blank"
              rel="noreferrer noopener"
            >
              Download document
            </a>
          </div>
        </div>
      </div>
    )
  }

  const documentPdfUrl = documentItem?.pdfUrl ? buildPdfProxyUrl(documentItem.pdfUrl, documentItem.title, false) : null

  return (
    <div className="max-w-5xl mx-auto px-4 py-16">
      <div className="rounded-3xl border border-slate-200 bg-white p-10 shadow-sm">
        <Link href="/education/listing" className="text-sm font-semibold text-violet-600 hover:text-violet-500">
          ← Back to institution listings
        </Link>
        <h1 className="mt-4 text-4xl font-semibold text-slate-900">{documentItem.institution.name}</h1>
        <p className="mt-3 text-slate-600">Document: {documentItem.title}</p>
        <div className="mt-8 space-y-6 text-slate-700">
          <p>
            This page contains the latest details for <strong>{documentItem.title}</strong>. You can download the document or review the summary below.s document content, download guides, or follow up with the school for admissions and course details.
          </p>
          <div className="rounded-3xl border border-slate-200 bg-slate-50 p-6">
            <p className="font-semibold text-slate-900">Document summary</p>
            <p className="mt-3 text-slate-600">{documentItem.description}</p>
          </div>
          <a
            href={documentPdfUrl}
            className="inline-flex items-center justify-center rounded-full bg-violet-600 px-6 py-3 text-sm font-semibold text-white hover:bg-violet-500"
            target="_blank"
            rel="noreferrer noopener"
          >
            Download document
          </a>
        </div>
      </div>
    </div>
  )
}
