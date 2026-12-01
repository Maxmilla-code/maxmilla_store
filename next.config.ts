import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Enables `forbidden()` (the 403 page, src/app/forbidden.tsx) for admin routes.
  experimental: { authInterrupts: true },
  images: {
    // Sample imagery only. Must match UNSPLASH_WIDTHS in src/lib/catalog.ts.
    remotePatterns: [1200, 2000].map((width) => ({
      protocol: "https" as const,
      hostname: "images.unsplash.com",
      pathname: "/photo-*",
      search: `?auto=format&fit=crop&q=70&w=${width}`,
    })),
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
