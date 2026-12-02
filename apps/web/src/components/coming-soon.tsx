import Link from "next/link";
import { Construction } from "lucide-react";
import { Badge, Card, CardContent } from "@g360/ui";
import { PageHeader } from "./page-header";

/**
 * Página de módulo ainda não implementado. Deixa explícito o que existe, o que falta
 * e de qual fonte o módulo depende — nunca simula dados.
 */
export function ComingSoon({
  eyebrow,
  title,
  description,
  phase,
  planned,
  dependsOn,
}: {
  eyebrow?: string;
  title: string;
  description: string;
  phase: number;
  planned: string[];
  dependsOn?: string[];
}) {
  return (
    <>
      <PageHeader eyebrow={eyebrow} title={title} description={description} />
      <div className="container-page py-8">
        <Card>
          <CardContent className="space-y-5 p-6">
            <div className="flex flex-wrap items-center gap-2">
              <Construction className="size-5 text-warning" aria-hidden="true" />
              <h2 className="text-lg font-semibold">Módulo em desenvolvimento</h2>
              <Badge tone="warning">Previsto na Fase {phase}</Badge>
            </div>
            <p className="text-muted-foreground">
              Esta seção ainda não exibe dados. Preferimos mostrar uma página vazia a publicar
              informações sem fonte verificada.
            </p>
            <div>
              <h3 className="font-medium">O que estará disponível</h3>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
                {planned.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </div>
            {dependsOn && dependsOn.length > 0 && (
              <div>
                <h3 className="font-medium">Depende de</h3>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
                  {dependsOn.map((d) => (
                    <li key={d}>{d}</li>
                  ))}
                </ul>
              </div>
            )}
            <p className="text-sm text-muted-foreground">
              Acompanhe a situação das integrações em{" "}
              <Link href="/status" className="text-accent-strong underline underline-offset-4">
                Status
              </Link>{" "}
              e veja o plano em{" "}
              <Link href="/metodologia" className="text-accent-strong underline underline-offset-4">
                Metodologia
              </Link>
              .
            </p>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
