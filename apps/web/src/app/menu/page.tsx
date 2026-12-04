import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { SmartSearch } from "@/components/smart-search";
import { FOOTER_LINKS, SITE_MAP } from "@/lib/site";
import { campaignPublished } from "@/lib/resgate";

export const metadata: Metadata = {
  title: "Menu",
  description: "Tudo o que há no Gravataí360, organizado por assunto, com busca.",
};

/**
 * Mapa completo do portal. É o destino do botão "Menu" no celular e do ícone de grade no
 * computador: uma página comum (funciona sem JavaScript e respeita a CSP), não uma gaveta.
 */
export const revalidate = 60;

export default async function MenuPage() {
  const rescueOn = await campaignPublished();
  const groups = SITE_MAP.map((g) => ({
    ...g,
    links: g.links.filter((l) => rescueOn || !l.href.startsWith("/resgate-voluntario")),
  }));
  return (
    <div className="container-page pb-10 pt-10 sm:pt-16">
      <p className="label-mono flex items-center gap-2.5 text-muted-foreground">
        <span className="size-1.5 rounded-full bg-accent-strong" aria-hidden="true" />
        Menu
      </p>
      <h1 className="enter display-2 mt-5 text-balance">Tudo no Gravataí360</h1>
      <div className="enter mt-8 max-w-2xl" style={{ "--d": "80ms" } as React.CSSProperties}>
        <SmartSearch />
      </div>

      <div className="mt-12 grid gap-x-10 gap-y-12 border-t border-foreground/15 pt-8 sm:mt-16 md:grid-cols-2 xl:grid-cols-3">
        {groups.map((g, gi) => (
          <nav
            key={g.title}
            aria-labelledby={`grupo-${gi}`}
            className="enter"
            style={{ "--d": `${120 + gi * 70}ms` } as React.CSSProperties}
          >
            <p className="label-mono text-muted-foreground">{g.description}</p>
            <h2 id={`grupo-${gi}`} className="mt-2 text-2xl font-semibold tracking-[-0.02em]">
              {g.title}
            </h2>
            <ul className="mt-4 divide-y divide-border overflow-hidden rounded-3xl border border-border bg-surface">
              {g.links.map((l) => (
                <li key={l.href}>
                  <Link
                    href={l.href}
                    className="group flex min-h-14 items-center gap-3 px-4 py-3 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                  >
                    <span className="min-w-0 flex-1 transition-transform duration-300 ease-[var(--ease-out)] [@media(hover:hover)]:group-hover:translate-x-1">
                      <span className="block font-medium">{l.label}</span>
                      <span className="block text-sm text-muted-foreground">{l.text}</span>
                    </span>
                    <ArrowUpRight
                      className="size-4 shrink-0 text-muted-foreground transition-[transform,color] duration-300 ease-[var(--ease-out)] group-hover:text-accent-strong [@media(hover:hover)]:group-hover:-translate-y-0.5 [@media(hover:hover)]:group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
        <nav
          aria-labelledby="grupo-conta"
          className="enter"
          style={{ "--d": "480ms" } as React.CSSProperties}
        >
          <p className="label-mono text-muted-foreground">Sua conta e o portal</p>
          <h2 id="grupo-conta" className="mt-2 text-2xl font-semibold tracking-[-0.02em]">
            Você e o Gravataí360
          </h2>
          <ul className="mt-4 flex flex-wrap gap-2">
            {[
              { href: "/perfil", label: "Minha conta" },
              { href: "/notificacoes", label: "Meus avisos" },
              ...FOOTER_LINKS,
            ].map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  className="press inline-flex min-h-10 items-center rounded-full border border-border px-4 text-sm transition-colors hover:border-foreground/40"
                >
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </div>
  );
}
