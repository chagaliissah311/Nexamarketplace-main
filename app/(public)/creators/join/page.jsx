import CreatorForm from '../../../../components/CreatorForm'

export const metadata = {
  title: 'Join as Creator - NexaMarketplace',
  description: 'Apply to join Nexa as a verified creator.'
}

export default function CreatorJoin() {
  return (
    <div className="max-w-3xl mx-auto px-4 py-16">
      <h1 className="text-2xl font-semibold mb-4">Apply to Join as a Creator</h1>
      <p className="text-slate-600 mb-6">Fill the form below to apply as a verified creator on Nexa.</p>
      <CreatorForm />
    </div>
  )
}

