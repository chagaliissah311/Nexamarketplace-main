import { createShareMetadata } from '@/lib/shareMetadata'

export const metadata = createShareMetadata({
  title: 'Agriculture - NexaAfriqa',
  description: 'Explore agricultural produce, inputs, and services from local Kenyan providers.',
  path: '/agriculture',
})

export default function AgriculturePage() {
  return (
    <div className="max-w-6xl mx-auto px-4 py-16">
      <h1 className="text-3xl font-semibold mb-4">Agriculture</h1>
      <p className="text-slate-600">Placeholder for agriculture marketplace and resources.</p>
    </div>
  )
}
