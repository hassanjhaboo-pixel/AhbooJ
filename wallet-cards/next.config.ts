import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  poweredByHeader: false, // do not tell visitors which framework this is
  // Which version is live, for the console's system change log. Vercel fills
  // these in at build time; locally they are empty and the log says so.
  env: {
    BUILD_SHA: process.env.VERCEL_GIT_COMMIT_SHA ?? '',
    BUILD_MESSAGE: (process.env.VERCEL_GIT_COMMIT_MESSAGE ?? '').slice(0, 2000),
    BUILT_AT: new Date().toISOString(),
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          // Browsers only ever use https for this site once they have seen it, for 2 years.
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
          // The camera is for the counter's QR scanner. Nothing here needs the rest.
          { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()' },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
        ],
      },
      {
        // A customer's booking page holds a secret link too.
        source: '/bk/:token*',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex' },
          { key: 'Cache-Control', value: 'private, no-store' },
        ],
      },
      {
        // Card pages hold a secret link: keep them out of search engines and shared caches.
        source: '/c/:token*',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex' },
          { key: 'Cache-Control', value: 'private, no-store' },
        ],
      },
    ]
  },
}

export default nextConfig
