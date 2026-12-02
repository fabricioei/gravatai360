import Link from "next/link";
import { FOOTER_LINKS, SITE } from "@/lib/site";
import { Logo } from "./logo";
import { A11yControls } from "./a11y-controls";

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-border bg-surface pb-24 lg:pb-0">
      <div className="container-page grid gap-8 py-10 md:grid-cols-[1.4fr_1fr]">
        <div className="space-y-3">
          <Logo />
          <div className="sm:hidden">
            <p className="text-sm font-medium">Tamanho das letras e modo escuro</p>
            <A11yControls />
          </div>
          <p className="max-w-md text-sm text-muted-foreground">
            {SITE.slogan} {SITE.concept}
          </p>
          <p className="max-w-md text-sm text-muted-foreground">
            Projeto independente e apartidário. Não representa oficialmente a Prefeitura nem a
            Câmara Municipal de Gravataí. As informações exibidas citam a fonte original e a data de
            atualização.
          </p>
        </div>
        <nav aria-label="Institucional">
          <ul className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
            {FOOTER_LINKS.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  className="text-muted-foreground hover:text-foreground hover:underline"
                >
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </footer>
  );
}
