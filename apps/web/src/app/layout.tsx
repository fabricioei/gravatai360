import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { headers } from "next/headers";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { SiteHeader } from "@/components/site-header";
import { CamaraLiveBanner } from "@/components/camara-live";
import { SiteFooter } from "@/components/site-footer";
import { MobileNav } from "@/components/mobile-nav";
import { Motion } from "@/components/motion";
import { THEME_INIT_SCRIPT } from "@/components/a11y-controls";
import { SITE } from "@/lib/site";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: `${SITE.name} — ${SITE.slogan}`, template: `%s · ${SITE.name}` },
  description: SITE.description,
  applicationName: SITE.name,
  // Sem título e descrição aqui: cada página usa os seus (<title> e description) na prévia do link. Com eles
  // no layout, o WhatsApp mostrava o título do site em todas as páginas.
  openGraph: {
    type: "website",
    locale: "pt_BR",
    siteName: SITE.name,
    images: [{ url: "/compartilhar/gravatai360.jpg", width: 1200, height: 630, alt: SITE.name }],
  },
  twitter: { card: "summary_large_image", images: ["/compartilhar/gravatai360.jpg"] },
  appleWebApp: { capable: true, title: SITE.name, statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FFFFFF" },
    { media: "(prefers-color-scheme: dark)", color: "#0B192C" },
  ],
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  // Nonce da CSP (src/proxy.ts). Ler o cabeçalho torna as páginas dinâmicas, o que a CSP com nonce exige.
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html
      lang="pt-BR"
      className={`${GeistSans.variable} ${GeistMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-dvh font-sans">
        {/* Aviso "Câmara ao vivo": só aparece durante a transmissão e não segura o resto da página. */}
        <Suspense fallback={null}>
          <CamaraLiveBanner />
        </Suspense>
        <SiteHeader />
        <main id="conteudo" tabIndex={-1} className="outline-none">
          {children}
        </main>
        <SiteFooter />
        <MobileNav />
        <Motion />
        {/* Contagem de visitas sem cookies (Umami, no próprio servidor). Sem o id configurado, não carrega. */}
        {process.env.UMAMI_WEBSITE_ID && (
          <script
            nonce={nonce}
            defer
            src="/contagem/script.js"
            data-website-id={process.env.UMAMI_WEBSITE_ID}
            data-host-url="/contagem"
            data-do-not-track="true"
          />
        )}
      </body>
    </html>
  );
}
