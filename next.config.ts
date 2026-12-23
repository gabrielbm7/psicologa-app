import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";
// Só em teste local: permite o simulador de login do Google.
const authOrigin = process.env.GOOGLE_AUTH_URL ? " " + new URL(process.env.GOOGLE_AUTH_URL).origin : "";

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  `form-action 'self' https://accounts.google.com${authOrigin}`,
  "object-src 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Links com segredo na URL: nunca enviar o endereço para outros sites.
      { source: "/alterar/:path*", headers: [{ key: "Referrer-Policy", value: "no-referrer" }] },
      { source: "/agendamento/:path*", headers: [{ key: "Referrer-Policy", value: "no-referrer" }] },
      { source: "/(admin|alterar|agendamento)/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex" }] },
      { source: "/api/:path*", headers: [{ key: "Cache-Control", value: "no-store" }] },
    ];
  },
};

export default nextConfig;
