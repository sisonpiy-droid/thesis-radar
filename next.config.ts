import type { NextConfig } from 'next';

const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  serverExternalPackages: ['pg', 'exceljs', 'jszip', 'docx', 'pptxgenjs', 'pdf-lib', 'unpdf'],
  async headers() {
    // The thesis PDFs are shown inside the desk, so only they may be framed, and only by this same site.
    return [
      { source: '/(.*)', headers: securityHeaders },
      { source: '/docs/:path*', headers: [{ key: 'X-Frame-Options', value: 'SAMEORIGIN' }] },
    ];
  },
};

export default nextConfig;
