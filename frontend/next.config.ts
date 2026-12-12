import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: [
    "192.168.16.1",
    "localhost:3000",
    "127.0.0.1:3000",
  ],
  experimental: {
    proxyTimeout: 120000,
    optimizePackageImports: ["motion", "motion/react", "react-day-picker"],
  },
  async rewrites() {
    // Di Docker, arahkan ke service backend (mis. http://backend:5000)
    const backendUrl = (
      process.env.BACKEND_INTERNAL_URL || "http://127.0.0.1:5000"
    ).replace(/\/+$/, "");
    return [
      {
        source: "/api/:path*",
        destination: `${backendUrl}/api/:path*`,
      },
    ];
  },
  async redirects() {
    return [
      {
        source: "/auth/login",
        destination: "/login",
        permanent: true,
      },
      {
        source: "/auth/register",
        destination: "/register",
        permanent: true,
      },
      {
        source: "/workspaces",
        destination: "/workspace",
        permanent: false,
      },
      {
        source: "/superadmin/workspaces",
        destination: "/workspace",
        permanent: false,
      },
      {
        source: "/superadmin",
        destination: "/kelola-admin",
        permanent: false,
      },
      {
        source: "/admins",
        destination: "/kelola-admin",
        permanent: false,
      },
      {
        source: "/riwayat",
        destination: "/jadwal-staff/riwayat",
        permanent: false,
      },
      {
        source: "/profile",
        destination: "/jadwal-staff/profile",
        permanent: false,
      },
      {
        source: "/profil",
        destination: "/jadwal-staff/profile",
        permanent: false,
      },
      {
        source: "/staff/riwayat",
        destination: "/jadwal-staff/riwayat",
        permanent: false,
      },
      {
        source: "/staff/profile",
        destination: "/jadwal-staff/profile",
        permanent: false,
      },
      {
        source: "/staff/profil",
        destination: "/jadwal-staff/profile",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
