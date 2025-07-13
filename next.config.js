/** @type {import('next').NextConfig} */
const nextConfig = {
  eslint: {
    // Lint is run separately via `npm run lint`; don't block production builds
    // on style-level findings.
    ignoreDuringBuilds: true,
  },
  typescript: {
    // Type errors must fail the build — the project type-checks cleanly.
    ignoreBuildErrors: false,
  },
  // Fixed port configuration
  env: {
    PORT: '3000',
    NEXT_PUBLIC_BACKEND_URL: process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:3001',
  },
  // Development server configuration
  ...(process.env.NODE_ENV === 'development' && {
    devIndicators: {
      buildActivity: true,
      buildActivityPosition: 'bottom-right',
    },
  }),
};

module.exports = nextConfig;