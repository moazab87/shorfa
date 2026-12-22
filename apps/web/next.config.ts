import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Browser calls go to /api/v1 on this origin, so the session cookie stays first-party (D01.e).
  // In deployment the reverse proxy routes /api to the API directly (F8); this rewrite serves
  // development and any setup without one.
  rewrites() {
    const api = process.env.API_INTERNAL_URL ?? 'http://127.0.0.1:3001';
    return Promise.resolve([{ source: '/api/v1/:path*', destination: `${api}/api/v1/:path*` }]);
  },
  redirects() {
    // Arabic is the default locale (D16.a).
    return Promise.resolve([{ source: '/', destination: '/ar', permanent: false }]);
  },
};

export default nextConfig;
