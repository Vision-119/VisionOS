import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Self-contained build in .next/standalone for the Docker image (Vercel ignores this).
  output: "standalone",
  cacheComponents: true,
  // Dev-only "N" badge: bottom-right so it doesn't cover the sidebar rail's 조직도 button.
  devIndicators: { position: "bottom-right" },
  partialPrefetching: true,
  // 영업기획팀 URL: 2026-12-09 sales-planning → visits, 2026-12-15 visits → planning
  // (영업기획 = 새 사업 찾기 전체, 방문은 그 안의 「영업보고」). Old bookmarks keep working.
  async redirects() {
    return [
      { source: "/sales/sales-planning", destination: "/sales/planning", permanent: false },
      { source: "/sales/sales-planning/:path+", destination: "/sales/planning/:path+", permanent: false },
      { source: "/sales/visits", destination: "/sales/planning/report", permanent: false },
      { source: "/sales/visits/:path+", destination: "/sales/planning/:path+", permanent: false },
      // 2026-12-15: 기사 목록·예산안은 영업분석의 근거 자료로 들어감.
      { source: "/sales/planning/news", destination: "/sales/planning/analysis", permanent: false },
      { source: "/sales/planning/budget", destination: "/sales/planning/analysis", permanent: false },
    ];
  },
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
