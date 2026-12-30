import type { NextConfig } from "next";
import withPWAInit, { runtimeCaching } from "@ducanh2912/next-pwa";

const withPWA = withPWAInit({
  dest: "public",
  disable: process.env.NODE_ENV === "development",
  register: true,
  // Never replay a trainee page from the service worker after disconnection.
  workboxOptions: {
    runtimeCaching: [
      { urlPattern: ({ url }) => /^\/coaching(?:\/|$)/.test(url.pathname), handler: "NetworkOnly" },
      ...runtimeCaching,
    ],
  },
});

const nextConfig: NextConfig = {
  // Action arguments can include credentials and private report fields.
  logging: { serverFunctions: false },
  devIndicators: false,
  turbopack: {},
};

export default withPWA(nextConfig);
