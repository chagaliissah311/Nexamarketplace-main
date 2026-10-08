export function buildCsp() {
  const isDev = process.env.NODE_ENV === 'development'
  // Clerk's bot protection uses Cloudflare Turnstile on sign-in/sign-up.
  // The challenge must be allowed in all three directives: its loader is a
  // script, the widget runs in an iframe, and it makes verification requests.
  const clerkCaptchaSource = 'https://challenges.cloudflare.com'

  if (isDev) {
    return [
      "default-src 'self'",
      "script-src 'self' 'unsafe-eval' 'unsafe-inline' https:",
      "worker-src 'self' blob:",
      "style-src 'self' 'unsafe-inline' https:",
      "img-src 'self' data: https: blob:",
      "media-src 'self' https:",
      "font-src 'self' data: https:",
      "connect-src 'self' https: wss:",
      "frame-src 'self' https:"
    ].join('; ')
  }

  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline' ${clerkCaptchaSource} https://clerk.accounts.dev https://clerk.nexaafriqa.com https://*.clerk.accounts.dev https://*.clerk.com https://*.clerkusercontent.com https://*.vercel.com https://*.vercel.app`,
    "worker-src 'self' blob:",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://*.googleapis.com",
    "img-src 'self' data: https: blob:",
    "media-src 'self' https:",
    "font-src 'self' data: https:",
    `connect-src 'self' https://*.ingest.sentry.io https://*.ingest.us.sentry.io https://*.ingest.de.sentry.io ${clerkCaptchaSource} https://upload.imagekit.io https://clerk.accounts.dev https://clerk.nexaafriqa.com https://*.clerk.accounts.dev https://*.clerk.com https://*.clerkusercontent.com https://clerk-telemetry.com https://*.clerk-telemetry.com https://*.vercel.com https://*.vercel.app wss:`,
    `frame-src 'self' ${clerkCaptchaSource} https://clerk.accounts.dev https://clerk.nexaafriqa.com https://*.clerk.accounts.dev https://*.clerk.com https://www.youtube-nocookie.com https://www.tiktok.com`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https://*.clerk.accounts.dev https://clerk.nexaafriqa.com"
  ].join('; ')
}
