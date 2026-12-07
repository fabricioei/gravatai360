import Link from "next/link";
import { Bell, LayoutGrid, Search } from "lucide-react";
import { Button } from "@g360/ui";
import { A11yControls } from "./a11y-controls";
import { Logo } from "./logo";
import { NavLinks } from "./nav-links";
import { UserMenuButton } from "./user-menu-button";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/90 backdrop-blur-xl supports-[backdrop-filter]:bg-background/75">
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
      >
        Pular para o conteúdo
      </a>
      <div className="container-page flex h-16 items-center gap-3 sm:h-[4.25rem] sm:gap-6">
        <Link href="/" aria-label="Gravataí360 — página inicial" className="shrink-0">
          <Logo />
        </Link>
        <nav aria-label="Navegação principal" className="site-nav hidden flex-1 lg:flex">
          <NavLinks />
        </nav>
        <div className="ml-auto flex items-center gap-0.5">
          {/* Entre 1024 e 1280 px o menu principal ocupa a linha: os controles de leitura saem (como no celular). */}
          <div className="hidden items-center sm:flex lg:hidden xl:flex">
            <A11yControls />
            <span className="mx-1.5 h-5 w-px bg-border" aria-hidden="true" />
          </div>
          <Button
            asChild
            variant="ghost"
            size="icon"
            aria-label="Buscar"
            className="text-muted-foreground hover:text-foreground max-sm:size-[44px]"
          >
            <Link href="/busca">
              <Search />
            </Link>
          </Button>
          <Button
            asChild
            variant="ghost"
            size="icon"
            aria-label="Menu completo"
            className="site-menu-button hidden text-muted-foreground hover:text-foreground lg:inline-flex"
          >
            <Link href="/menu">
              <LayoutGrid />
            </Link>
          </Button>
          <Button
            asChild
            variant="ghost"
            size="icon"
            aria-label="Notificações"
            className="hidden text-muted-foreground hover:text-foreground sm:inline-flex"
          >
            <Link href="/notificacoes">
              <Bell />
            </Link>
          </Button>
          <div className="sm:ml-2">
            <UserMenuButton />
          </div>
        </div>
      </div>
    </header>
  );
}
