import { SignIn } from '@clerk/nextjs'
import { safeReturnPath } from '@/lib/authReturn'

export default async function SignInPage({ searchParams }) {
  const params = await searchParams
  const redirectUrl = safeReturnPath(params?.redirect_url)
  const publishableKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || process.env.CLERK_PUBLISHABLE_KEY

  if (!publishableKey) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <h1 className="text-2xl font-semibold text-slate-900">Authentication is unavailable</h1>
          <p className="mt-3 text-sm text-slate-600">
            The sign-in service is not configured for this deployment. Please contact the site administrator.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <SignIn
        signInUrl="/sign-in"
        signUpUrl={`/sign-up?redirect_url=${encodeURIComponent(redirectUrl)}`}
        signUpForceRedirectUrl={redirectUrl}
        fallbackRedirectUrl={redirectUrl}
        forceRedirectUrl={redirectUrl}
      />
    </div>
  )
}
