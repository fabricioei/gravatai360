import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@g360/database";
import { PageHeader } from "@/components/page-header";
import { getMunicipality } from "@/lib/data";

export const metadata: Metadata = {
  title: "Meu bairro",
  description: "Informações de Gravataí organizadas por bairro.",
};
export const dynamic = "force-dynamic";

export default async function NeighborhoodPage() {
  const m = await getMunicipality().catch(() => null);
  const neighborhoods = m
    ? await prisma.neighborhood
        .findMany({
          where: { municipalityId: m.id },
          orderBy: { name: "asc" },
          select: { name: true, slug: true },
        })
        .catch(() => [])
    : [];
  return (
    <>
      <PageHeader
        eyebrow="Cidade"
        title="Meu bairro"
        description="Informações da cidade organizadas por bairro."
      />
      <div className="container-page max-w-3xl space-y-6 py-8">
        {neighborhoods.length === 0 ? (
          <div className="space-y-3">
            <p>
              Esta área ainda não tem dados. Para mostrar informações por bairro de forma correta,
              precisamos dos limites oficiais dos bairros de Gravataí, e eles ainda não foram
              carregados de uma fonte oficial. Não vamos desenhar bairros por estimativa.
            </p>
            <p className="text-muted-foreground">Enquanto isso, você pode:</p>
            <ul className="list-disc space-y-1 pl-6">
              <li>
                <Link href="/obras" className="underline">
                  ver obras e contratos de engenharia
                </Link>
                ;
              </li>
              <li>
                <Link href="/ideias" className="underline">
                  propor uma melhoria para o seu bairro
                </Link>
                ;
              </li>
              <li>
                <Link href="/minha-voz" className="underline">
                  perguntar a um vereador
                </Link>
                .
              </li>
            </ul>
          </div>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {neighborhoods.map((n) => (
              <li key={n.slug} className="rounded-xl border border-border p-3">
                {n.name}
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
