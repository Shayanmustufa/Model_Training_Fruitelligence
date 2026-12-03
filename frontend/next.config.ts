import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  ...(process.env.OPERATIONS_PREVIEW === "1" && process.env.NODE_ENV === "development" ? { distDir: ".next-operations" } : {}),
};

export default withNextIntl(nextConfig);
