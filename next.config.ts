import type { NextConfig } from "next";
import withPWAInit, { runtimeCaching } from "@ducanh2912/next-pwa";

const withPWA = withPWAInit({
  dest: "public",
  disable: process.env.NODE_ENV === "development",
  register: true,
  // Fetch private plans, progress and coach relationships from the server.
  workboxOptions: {
    runtimeCaching: [
      {
        urlPattern: ({ url }) =>
          /^\/(?:coaching|nutrition|history|admin|settings)(?:\/|$)/.test(url.pathname),
        handler: "NetworkOnly",
      },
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
