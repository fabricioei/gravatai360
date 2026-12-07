"use client";
import Link from "next/link";
import { LogIn, UserRound } from "lucide-react";
import { Button } from "@g360/ui";
import { authClient } from "@/lib/auth-client";

/** Lido no cliente para manter as páginas públicas estáticas e cacheáveis. */
export function UserMenuButton() {
  const { data, isPending } = authClient.useSession();
  if (isPending)
    return (
      <span
        className="hidden h-9 w-24 animate-pulse rounded-xl bg-muted sm:inline-block"
        aria-hidden="true"
      />
    );
  // No celular, só o ícone (o menu inferior não tem mais "Perfil"); a partir de sm, com texto.
  const mobile = (href: string, label: string) => (
    <Button
      asChild
      variant="ghost"
      size="icon"
      aria-label={label}
      className="text-muted-foreground hover:text-foreground max-sm:size-[44px] sm:hidden"
    >
      <Link href={href}>
        <UserRound />
      </Link>
    </Button>
  );
  if (data?.user) {
    return (
      <>
        {mobile("/perfil", "Minha conta")}
        <Button asChild variant="outline" size="sm" className="press hidden sm:inline-flex">
          <Link href="/perfil">
            <UserRound /> {data.user.name.split(" ")[0]}
          </Link>
        </Button>
      </>
    );
  }
  return (
    <>
      {mobile("/entrar", "Entrar")}
      <Button asChild variant="primary" size="sm" className="press hidden sm:inline-flex">
        <Link href="/entrar">
          <LogIn /> Entrar
        </Link>
      </Button>
    </>
  );
}
