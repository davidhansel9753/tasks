import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: [
    "@electric-sql/pglite",
    "pg",
    "exceljs",
    "google-auth-library",
  ],
};

export default nextConfig;
