import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // three.js ships untranspiled ESM addons that drei imports.
  transpilePackages: ["three"],
};

export default nextConfig;
