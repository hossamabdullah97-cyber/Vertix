import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dirname = path.dirname(fileURLToPath(import.meta.url));

// Standalone output is only enabled for Docker builds (BUILD_STANDALONE=1).
// It relies on symlinks that Windows blocks without elevated permissions, so it
// stays off for local dev builds.
const standalone = process.env.BUILD_STANDALONE === '1';

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // The host adds none of these. No page of this app is meant to be framed by
  // another site (the mobile app opens it in a web view, not a frame), so the
  // sign-in page cannot be laid under someone else's clicks.
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
        ],
      },
      // Files that stay as they are under their name: a phone that has been here asks for none of them again.
      { source: '/fonts/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
      ...['covers', 'samples', 'brands'].map((dir) => ({ source: `/${dir}/:path*`, headers: [{ key: 'Cache-Control', value: 'public, max-age=2592000, stale-while-revalidate=604800' }] })),
    ];
  },
  // Which build a browser was running when it reported an error (lib/report-error.ts).
  env: { NEXT_PUBLIC_RELEASE: process.env.RELEASE || new Date().toISOString().slice(0, 16).replace('T', ' ') },
  transpilePackages: ['@vertex/shared'],
  // Strip console.* (except error/warn) from production bundles.
  compiler: {
    removeConsole:
      process.env.NODE_ENV === 'production' ? { exclude: ['error', 'warn'] } : false,
  },
  // Tree-shake large barrel imports (framer-motion) for smaller vendor chunks.
  experimental: {
    optimizePackageImports: ['framer-motion'],
    // A build beside the live site (Hostinger, one account's CPU and memory
    // for both): one worker, slower but leaving room for the site serving.
    ...(process.env.GENTLE_BUILD === '1' ? { cpus: 1, workerThreads: false } : {}),
  },
  // The library that draws a card's QR code as a picture: its WebAssembly half, which runs where a
  // host does not let its own program (Hostinger), is asked for by name only once the other failed.
  outputFileTracingIncludes: { '/c/[[]slug[]]/qr': ['./node_modules/@img/sharp-wasm32/**/*', '../../node_modules/.pnpm/@img+sharp-*/**/*', '../../node_modules/.pnpm/@emnapi+runtime*/**/*', '../../node_modules/.pnpm/node_modules/@img/*'] },
  ...(standalone ? { outputFileTracingRoot: path.join(dirname, '../../') } : {}),
  ...(standalone ? { output: 'standalone' } : {}),
};

export default nextConfig;
