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
  if (data?.user) {
    return (
      <Button asChild variant="outline" size="sm" className="hidden sm:inline-flex">
        <Link href="/perfil">
          <UserRound /> {data.user.name.split(" ")[0]}
        </Link>
      </Button>
    );
  }
  return (
    <Button asChild variant="primary" size="sm" className="hidden sm:inline-flex">
      <Link href="/entrar">
        <LogIn /> Entrar
      </Link>
    </Button>
  );
}
