import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // lib/am-engine runs the AM Core Perf dashboard script (vendor/am-core-perf) server-side
  serverExternalPackages: ["linkedom"],
  outputFileTracingIncludes: {
    "/api/cron/meet-sync": ["./vendor/am-core-perf/**"],
    "/api/am/sync": ["./vendor/am-core-perf/**"],
  },
};

export default nextConfig;
