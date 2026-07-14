import Link from 'next/link'

const CreatorsSection = () => {
  return (
    <section className="py-16 bg-slate-800 text-white">
      <div className="max-w-6xl mx-auto px-4">
        <h3 className="text-2xl font-semibold mb-3">Creators & Talent</h3>
        <p className="text-slate-300 mb-6 max-w-2xl">Find dancers, musicians, writers and multimedia creators. Join the community and showcase your work.</p>
        <div className="flex gap-3">
          <Link href="/creators" className="inline-block bg-white text-slate-900 px-5 py-3 rounded">
            Discover Creators
          </Link>
          <Link href="/creators/join" className="inline-block bg-purple-600 hover:bg-purple-700 text-white px-5 py-3 rounded">
            Join Creators
          </Link>
        </div>
      </div>
    </section>
  )
}

export default CreatorsSection
