import Link from "next/link";
import { Bell, Search } from "lucide-react";
import { Button } from "@g360/ui";
import { A11yControls } from "./a11y-controls";
import { Logo } from "./logo";
import { NavLinks } from "./nav-links";
import { UserMenuButton } from "./user-menu-button";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/70">
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
      >
        Pular para o conteúdo
      </a>
      <div className="container-page flex h-16 items-center gap-4">
        <Link href="/" aria-label="Gravataí360 — página inicial" className="shrink-0">
          <Logo />
        </Link>
        <nav aria-label="Navegação principal" className="hidden flex-1 justify-center lg:flex">
          <NavLinks />
        </nav>
        <div className="ml-auto flex items-center gap-1">
          <div className="hidden sm:block">
            <A11yControls />
          </div>
          <Button asChild variant="ghost" size="icon" aria-label="Buscar">
            <Link href="/busca">
              <Search />
            </Link>
          </Button>
          <Button asChild variant="ghost" size="icon" aria-label="Notificações">
            <Link href="/notificacoes">
              <Bell />
            </Link>
          </Button>
          <UserMenuButton />
        </div>
      </div>
    </header>
  );
}
