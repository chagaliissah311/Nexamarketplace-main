import { SignIn } from '@clerk/nextjs'

export default async function SignInPage({ searchParams }) {
  const params = await searchParams
  const redirectUrl = typeof params?.redirect_url === 'string' ? params.redirect_url : '/'

  return (
    <div className="flex min-h-screen items-center justify-center">
      <SignIn fallbackRedirectUrl={redirectUrl} forceRedirectUrl={redirectUrl} />
    </div>
  )
}
