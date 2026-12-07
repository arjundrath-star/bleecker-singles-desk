import type { NextConfig } from "next";

// cacheComponents is left off on purpose: the build spec requires
// `export const dynamic = 'force-dynamic'` on every DB route, which
// Next 16 rejects when Cache Components is enabled.
const nextConfig: NextConfig = {
  devIndicators: false,
  serverExternalPackages: ["better-sqlite3", "sharp"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
