import { withSentryConfig } from "@sentry/nextjs";
/** @type {import('next').NextConfig} */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-XSS-Protection", value: "1; mode=block" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains; preload" }
];

const nextConfig = {
  outputFileTracingIncludes: {
    '/api/tickets/*': ['./public/images/tickets/gold-arts-background.jpg'],
    '/api/inngest': ['./public/images/tickets/gold-arts-background.jpg'],
  },
  // Optional CDN host for static assets. Set `NEXT_PUBLIC_CDN_URL` in production
  // to serve static assets from your CDN (Cloudflare/Vercel Edge). Example:
  // NEXT_PUBLIC_CDN_URL=https://cdn.example.com
  assetPrefix: process.env.NEXT_PUBLIC_CDN_URL || '',
  images: {
    formats: ['image/avif', 'image/webp'],
    minimumCacheTTL: 86400,
    deviceSizes: [360, 640, 768, 1024, 1280, 1536],
    imageSizes: [32, 48, 64, 96, 128, 256, 384],
    remotePatterns: [
      { protocol: 'https', hostname: 'ik.imagekit.io' },
      // Keep this list explicit: Next's optimizer fetches these URLs server-side.
      { protocol: 'https', hostname: 'img.clerk.com' },
      { protocol: 'https', hostname: '*.clerkusercontent.com' },
    ]
  },
  poweredByHeader: false,
  compress: true,
  experimental: {
    optimizePackageImports: ['lucide-react', 'recharts'],
  },
  async headers() {
    return [
      {
        source: '/:asset((?:images|assets|public)/:path*)',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }]
      },
      {
        source: '/api/products',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=300, stale-while-revalidate=60' }]
      },
      {
        source: '/(explore|search)',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=300, stale-while-revalidate=60' }]
      },
      {
        source: "/(.*)",
        headers: [...securityHeaders]
      }
    ];
  }
};

export default withSentryConfig(nextConfig, {
  // For all available options, see:
  // https://www.npmjs.com/package/@sentry/webpack-plugin#options

  org: "nexamarketplace",

  project: "javascript-nextjs",

  // Only print logs for uploading source maps in CI
  silent: !process.env.CI,

  // For all available options, see:
  // https://docs.sentry.io/platforms/javascript/guides/nextjs/manual-setup/

  // Upload a larger set of source maps for prettier stack traces (increases build time)
  widenClientFileUpload: true,

  // Route browser requests to Sentry through a Next.js rewrite to circumvent ad-blockers.
  // This can increase your server load as well as your hosting bill.
  // Note: Check that the configured route will not match with your Next.js middleware, otherwise reporting of client-
  // side errors will fail.
  tunnelRoute: "/monitoring",

  webpack: {
    // Enables automatic instrumentation of Vercel Cron Monitors. (Does not yet work with App Router route handlers.)
    // See the following for more information:
    // https://docs.sentry.io/product/crons/
    // https://vercel.com/docs/cron-jobs
    automaticVercelMonitors: true,

    // Tree-shaking options for reducing bundle size
    treeshake: {
      // Automatically tree-shake Sentry logger statements to reduce bundle size
      removeDebugLogging: true,
    },
  }
});
