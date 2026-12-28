import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Claims moved to /billing. Temporary (307), so /admin/billing can come back if the export does.
  async redirects() {
    return [
      { source: '/admin/billing', destination: '/billing', permanent: false },
      { source: '/admin/billing/claims/:path*', destination: '/billing/:path*', permanent: false },
    ]
  },
};

export default nextConfig;
