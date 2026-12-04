import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // lib/am-engine runs the AM Core Perf dashboard script (vendor/am-core-perf) server-side
  serverExternalPackages: ["linkedom"],
  // KPI evidence uploads (/kpi-entry) are up to 4 MB; Vercel's request cap is 4.5 MB.
  experimental: { serverActions: { bodySizeLimit: "4.5mb" } },
  outputFileTracingIncludes: {
    "/api/cron/meet-sync": ["./vendor/am-core-perf/**"],
    "/api/am/sync": ["./vendor/am-core-perf/**"],
  },
};

export default nextConfig;
