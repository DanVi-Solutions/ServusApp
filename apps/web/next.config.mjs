import path from "path";

function resolveOrigin(url) {
  if (!url) return "";
  try {
    return new URL(url).origin;
  } catch {
    return "";
  }
}

function buildContentSecurityPolicy() {
  const isProd = process.env.NODE_ENV === "production";
  const apiOrigin = resolveOrigin(process.env.NEXT_PUBLIC_API_HOST);

  const scriptSrc = isProd ? "'self' 'unsafe-inline'" : "'self' 'unsafe-inline' 'unsafe-eval'";
  const connectSources = isProd
    ? ["'self'", apiOrigin || "https:"]
    : [
        "'self'",
        apiOrigin,
        "http://localhost:*",
        "ws://localhost:*",
        "http://127.0.0.1:*",
        "ws://127.0.0.1:*",
        "https:",
        "ws:",
        "wss:",
      ];

  const directives = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    ...(isProd ? ["frame-ancestors 'none'"] : []),
    "form-action 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    "img-src 'self' data: blob: https:",
    "media-src 'self' blob: https:",
    "worker-src 'self'",
    "manifest-src 'self'",
    `connect-src ${[...new Set(connectSources.filter(Boolean))].join(" ")}`,
  ];

  if (isProd) {
    directives.push("upgrade-insecure-requests");
  }

  return directives.join("; ");
}

const allowedDevOrigins =
  process.env.NODE_ENV !== "production" && process.env.NEXT_ALLOWED_DEV_ORIGINS
    ? process.env.NEXT_ALLOWED_DEV_ORIGINS.split(",")
        .map((origin) => origin.trim())
        .filter(Boolean)
    : undefined;

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  outputFileTracingRoot: path.join(import.meta.dirname, "../../"),
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  ...(allowedDevOrigins?.length ? { allowedDevOrigins } : {}),
  async rewrites() {
    if (
      process.env.NODE_ENV === "production" ||
      process.env.NEXT_PUBLIC_API_HOST !== "/_api"
    ) {
      return [];
    }
    const apiPort = process.env.SERVUS_API_PORT || "3333";
    return [
      {
        source: "/_api/:path*",
        destination: `http://127.0.0.1:${apiPort}/:path*`,
      },
    ];
  },
  async headers() {
    const isProd = process.env.NODE_ENV === "production";
    const securityHeaders = [
      { key: "Content-Security-Policy", value: buildContentSecurityPolicy() },
      { key: "X-Content-Type-Options", value: "nosniff" },
      ...(isProd ? [{ key: "X-Frame-Options", value: "DENY" }] : []),
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      {
        key: "Permissions-Policy",
        value: "camera=(self), microphone=(), geolocation=(), payment=(), usb=()",
      },
      ...(isProd
        ? [
            {
              key: "Strict-Transport-Security",
              value: "max-age=31536000; includeSubDomains",
            },
          ]
        : []),
    ];

    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },
  async redirects() {
    return [
      {
        source: "/agenda-sobrenatural",
        destination: "/agenda-anual",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
