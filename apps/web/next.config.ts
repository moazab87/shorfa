import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  redirects() {
    // Arabic is the default locale (D16.a).
    return Promise.resolve([{ source: '/', destination: '/ar', permanent: false }]);
  },
};

export default nextConfig;
