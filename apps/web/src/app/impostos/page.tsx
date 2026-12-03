import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Card } from "@g360/ui";
import { PageHeader } from "@/components/page-header";
import { getPublishedIptuRule } from "@/lib/tax";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Impostos e meu bolso",
  description:
    "IPTU, ISS, taxas e mudanças tributárias em Gravataí, com a lei de origem e simulador.",
};

const SECTIONS = [
  {
    href: "/impostos/iptu",
    title: "IPTU",
    text: "Alíquotas, planta de valores e base legal do exercício vigente.",
    ready: true,
    needsIptu: true,
  },
  {
    href: "/impostos/simulador",
    title: "Simulador de IPTU",
    text: "Estimativa com a fórmula aberta e cada etapa do cálculo.",
    ready: true,
    needsIptu: true,
  },
  {
    href: "/impostos/iss",
    title: "ISS",
    text: "Arrecadação por ano, com a fonte oficial. Alíquotas aguardam conferência da lei.",
    ready: true,
  },
  {
    href: "/projetos-de-lei?q=tribut",
    title: "Projetos que mexem com impostos",
    text: "Propostas na Câmara que alteram tributos ou taxas.",
    ready: true,
  },
];

export default async function TaxesPage() {
  const hasIptu = Boolean(await getPublishedIptuRule().catch(() => null));
  return (
    <>
      <PageHeader
        eyebrow="Impostos"
        title="Impostos e meu bolso"
        description="Quanto e por que você paga. Cada regra vem com a lei de origem; quando a regra ainda não foi conferida, avisamos em vez de estimar."
      />
      <div className="container-page py-8">
        <ul className="grid gap-3 sm:grid-cols-2">
          {SECTIONS.map((s) => (
            <li key={s.href}>
              <Link href={s.href} className="group block h-full">
                <Card className="h-full space-y-2 p-4 group-hover:border-accent group-focus-visible:ring-2 group-focus-visible:ring-ring">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{s.title}</span>
                    {s.ready && (hasIptu || !("needsIptu" in s)) ? (
                      <Badge tone="success">Disponível</Badge>
                    ) : (
                      <Badge>Em preparação</Badge>
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground">{s.text}</p>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
