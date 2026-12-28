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
    useTypeScriptCli: false,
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

export default nextConfig;
