import path from "node:path";
import type { NextConfig } from "next";

const isProd = process.env.NODE_ENV === "production";

/** Cabeçalhos de segurança aplicados a todas as rotas. A CSP (com nonce por requisição) fica em src/proxy.ts. */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(self), geolocation=(self), payment=()",
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ...(isProd
    ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }]
    : []),
];

const nextConfig: NextConfig = {
  output: "standalone",
  // Monorepo: rastreia dependências a partir da raiz para a imagem Docker standalone.
  outputFileTracingRoot: path.resolve(process.cwd(), "../.."),
  reactStrictMode: true,
  poweredByHeader: false,
  // Importação JSON pelo painel (até 1 MB) e fotos de problemas urbanos (até 8 MB, validado na ação).
  experimental: { serverActions: { bodySizeLimit: "9mb" } },
  transpilePackages: ["@g360/ui", "@g360/shared", "@g360/database", "@g360/ai"],
  serverExternalPackages: ["@prisma/client", "pg"],
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
