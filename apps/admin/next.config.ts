import type { NextConfig } from "next";

const api = process.env.NETTIO_API_URL;
if (!api) throw new Error("NETTIO_API_URL must be configured.");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async rewrites() {
    const origin = api.replace(/\/$/, "");
    return [
      { source: "/api/auth/:path*", destination: `${origin}/api/auth/:path*` },
      { source: "/api/v1/:path*", destination: `${origin}/api/v1/:path*` }
    ];
  },
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "Referrer-Policy", value: "no-referrer" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" }
      ]
    }];
  }
};

export default nextConfig;
