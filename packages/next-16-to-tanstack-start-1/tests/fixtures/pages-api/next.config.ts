import type { NextConfig } from "next";

const config: NextConfig = {
  async headers() {
    return [{ source: "/api/:path*", headers: [{ key: "x-config", value: "yes" }] }];
  },
};

export default config;
