/** @type {import('next').NextConfig} */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-XSS-Protection", value: "1; mode=block" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" }
];

const csp = ["default-src 'self'", "script-src 'self' 'unsafe-eval' 'unsafe-inline' https://clerk.accounts.dev https://*.clerk.accounts.dev https://*.clerk.com https://*.clerkusercontent.com https://*.lucide-react.com", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: https: blob:", "font-src 'self' data: https:", "connect-src 'self' https://clerk.accounts.dev https://*.clerk.accounts.dev https://*.clerk.com https://*.clerkusercontent.com https://*.vercel.com", "frame-src 'self' https://clerk.accounts.dev https://*.clerk.accounts.dev https://*.clerk.com"];

const nextConfig = {
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: '**' }
    ]
  },
  poweredByHeader: false,
  compress: true,
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          ...securityHeaders,
          { key: "Content-Security-Policy", value: csp.join("; ") }
        ]
      }
    ];
  }
};

export default nextConfig;
