import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { Button } from "@g360/ui";

export const metadata = { title: "Acesso negado", robots: { index: false } };

export default function Denied() {
  return (
    <div className="container-page grid min-h-[60dvh] place-items-center py-10 text-center">
      <div className="space-y-4">
        <ShieldAlert className="mx-auto size-10 text-warning" aria-hidden="true" />
        <h1 className="text-2xl font-semibold">Você não tem permissão para acessar esta área</h1>
        <p className="text-muted-foreground">
          Se acredita que isso é um erro, fale com a administração do projeto.
        </p>
        <Button asChild>
          <Link href="/">Voltar ao início</Link>
        </Button>
      </div>
    </div>
  );
}
