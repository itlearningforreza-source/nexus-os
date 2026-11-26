/** @type {import('next').NextConfig} */
// Next 16: Turbopack is the default bundler and `experimental` was removed;
// `serverExternalPackages` replaced `experimental.serverComponentsExternalPackages`.
const nextConfig = {
  serverExternalPackages: ['better-sqlite3'],
  // Exclude test files from TypeScript compilation during build
  typescript: {
    ignoreBuildErrors: false,
  },
};

module.exports = nextConfig;
