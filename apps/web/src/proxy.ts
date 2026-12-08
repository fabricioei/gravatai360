import { NextResponse, type NextRequest } from "next/server";

/**
 * Content-Security-Policy com nonce por requisição (Fase 7).
 * Scripts só rodam com o nonce desta resposta ('strict-dynamic' libera os que eles carregarem); nada de
 * 'unsafe-inline' para scripts. O Next.js aplica o nonce aos próprios scripts ao ler este cabeçalho
 * da requisição, e o layout aplica ao script de tema. Estilos continuam com 'unsafe-inline' (atributos style
 * do React e das fontes); não executam código.
 */
/** Origem dos mapas (estilo, blocos vetoriais, fontes e ícones do mapa base). */
export function mapOrigin(styleUrl = process.env.NEXT_PUBLIC_MAP_STYLE_URL ?? DEFAULT_MAP_STYLE) {
  try {
    const u = new URL(styleUrl);
    return u.protocol === "https:" ? u.origin : null;
  } catch {
    return null;
  }
}
export const DEFAULT_MAP_STYLE = "https://tiles.openfreemap.org/styles/liberty";

export function buildCsp(nonce: string, dev = process.env.NODE_ENV !== "production") {
  const map = mapOrigin();
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    `connect-src 'self'${map ? ` ${map}` : ""}`,
    // Mapa: o MapLibre roda o processamento num worker servido pelo próprio site (/vendor).
    "worker-src 'self' blob:",
    // Posts públicos dos grupos de resgate (incorporação oficial do Instagram) e transmissão da Câmara
    // (YouTube em modo de privacidade aprimorada, carregado só quando a pessoa toca em "Assistir").
    "frame-src https://www.instagram.com https://www.youtube-nocookie.com",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join("; ");
}

export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const csp = buildCsp(nonce);
  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", csp);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  // Arquivos estáticos não precisam de nonce (e assim continuam em cache).
  matcher: [
    {
      source:
        "/((?!_next/static|_next/image|favicon.ico|icon|apple-icon|robots.txt|sitemap.xml|manifest.webmanifest).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
