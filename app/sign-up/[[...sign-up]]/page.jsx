import { SignUp } from '@clerk/nextjs'
import { safeReturnPath, signInHref } from '@/lib/authReturn'

export default async function SignUpPage({ searchParams }) {
  const params = await searchParams
  const redirectUrl = safeReturnPath(params?.redirect_url)
  return (
    <div className="flex min-h-screen items-center justify-center">
      <SignUp signInUrl={signInHref(redirectUrl)} fallbackRedirectUrl={redirectUrl} forceRedirectUrl={redirectUrl} signInForceRedirectUrl={redirectUrl} />
    </div>
  )
}
