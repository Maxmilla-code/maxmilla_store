import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Enables `forbidden()` (the 403 page, src/app/forbidden.tsx) for admin routes.
  experimental: { authInterrupts: true },
  images: {
    remotePatterns: [
      // Legacy seed / editorial Unsplash URLs. Must match UNSPLASH_WIDTHS.
      ...[1200, 2000].map((width) => ({
        protocol: "https" as const,
        hostname: "images.unsplash.com",
        pathname: "/photo-*",
        search: `?auto=format&fit=crop&q=70&w=${width}`,
      })),
      // Admin-uploaded product photos in Vercel Blob.
      {
        protocol: "https" as const,
        hostname: "*.public.blob.vercel-storage.com",
      },
    ],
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
