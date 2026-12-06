import { createShareMetadata } from '@/lib/shareMetadata'

export const metadata = createShareMetadata({
  title: 'Resources - NexaAfriqa',
  description: 'Resources, guides, and support for sellers and creators.',
  path: '/resources',
})

export default function ResourcesPage() {
  return (
    <div className="max-w-6xl mx-auto px-4 py-16">
      <h1 className="text-3xl font-semibold mb-4">Resources</h1>
      <p className="text-slate-600">Placeholder for guides, help articles, and downloads.</p>
    </div>
  )
}
