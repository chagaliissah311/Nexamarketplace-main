import CreatorForm from '../../../../components/CreatorForm'
import Link from 'next/link'
import { createShareMetadata } from '@/lib/shareMetadata'

export const metadata = createShareMetadata({
  title: 'Join as a Creator | NexaAfriqa',
  description: 'Apply to join NexaAfriqa as a verified creator and showcase your work to a growing community across Kenya.',
  path: '/creators/join',
})

export default function CreatorJoin() {
  return (
    <div className="max-w-3xl mx-auto px-4 py-16">
      <h1 className="text-2xl font-semibold mb-4">Apply to Join as a Creator</h1>
      <p className="text-slate-600 mb-3">Fill the form below to apply as a verified creator on Nexa.</p>
      <p className="mb-6 rounded-lg bg-slate-50 p-4 text-sm text-slate-600">
        You need to be signed in and have an approved active store to apply.{' '}
        <Link className="font-semibold underline" href="/sign-in?redirect_url=%2Fcreators%2Fjoin">Sign in</Link>
        {' '}or{' '}
        <Link className="font-semibold underline" href="/create-store">apply for a store</Link>
        {' '}first.
      </p>
      <CreatorForm />
    </div>
  )
}
