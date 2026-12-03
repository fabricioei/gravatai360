import Link from "next/link";
import { FOOTER_LINKS, SITE } from "@/lib/site";
import { Logo } from "./logo";
import { A11yControls } from "./a11y-controls";

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t sm:mt-36 border-border bg-surface pb-24 lg:pb-0">
      <div className="container-page pt-14 sm:pt-24">
        <p className="display-2 max-w-[18ch] text-balance">
          {SITE.concept.replace(/\.$/, "")}
          <span className="text-accent-strong">.</span>
        </p>
      </div>
      <div className="container-page grid gap-10 py-12 md:grid-cols-[1.5fr_1fr] md:py-16">
        <div className="space-y-4">
          <Logo />
          <p className="max-w-sm text-pretty text-sm leading-relaxed text-muted-foreground">
            {SITE.slogan}
          </p>
          <div className="sm:hidden">
            <p className="text-sm font-medium">Tamanho das letras e modo escuro</p>
            <div className="-ml-2.5 mt-1">
              <A11yControls />
            </div>
          </div>
        </div>
        <nav aria-label="Institucional">
          <p className="text-xs font-medium uppercase tracking-[0.08em] text-muted-foreground">
            Institucional
          </p>
          <ul className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
            {FOOTER_LINKS.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  className="text-foreground/80 underline-offset-4 transition-colors hover:text-foreground hover:underline"
                >
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <div className="border-t border-border">
        <p className="container-page py-6 text-xs leading-relaxed text-muted-foreground">
          Projeto independente e apartidário. Não representa oficialmente a Prefeitura nem a Câmara
          Municipal de Gravataí. As informações exibidas citam a fonte original e a data de
          atualização.
        </p>
      </div>
    </footer>
  );
}
