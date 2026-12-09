import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Self-contained build in .next/standalone for the Docker image (Vercel ignores this).
  output: "standalone",
  cacheComponents: true,
  // Dev-only "N" badge: bottom-right so it doesn't cover the sidebar rail's 조직도 button.
  devIndicators: { position: "bottom-right" },
  partialPrefetching: true,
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
