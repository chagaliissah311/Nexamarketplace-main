import { notFound } from 'next/navigation'

export async function generateStaticParams() { return [] }

export default function CreatorPage({ params }) {
  const { id } = params
  if (!id) return notFound()

  return (
    <div className="max-w-4xl mx-auto px-4 py-16">
      <h1 className="text-2xl font-semibold">Creator {id}</h1>
      <p className="text-slate-600 mt-2">Placeholder for individual creator profile.</p>
    </div>
  )
}
