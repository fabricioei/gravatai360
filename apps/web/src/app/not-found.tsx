import Link from "next/link";
import { Button } from "@g360/ui";

export default function NotFound() {
  return (
    <div className="container-page grid min-h-[60dvh] place-items-center py-10 text-center">
      <div className="space-y-4">
        <p className="text-sm font-semibold text-accent-strong">Erro 404</p>
        <h1 className="text-3xl font-semibold">Página não encontrada</h1>
        <p className="text-muted-foreground">
          O endereço pode ter mudado ou a informação ainda não foi publicada.
        </p>
        <Button asChild>
          <Link href="/">Voltar ao início</Link>
        </Button>
      </div>
    </div>
  );
}
