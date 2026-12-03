import type { Metadata } from "next";
import { Badge } from "@g360/ui";
import { IndexList } from "@/components/index-list";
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
      <div className="container-page py-8 sm:py-12">
        <IndexList
          items={SECTIONS.map((s) => ({
            ...s,
            badge:
              s.ready && (hasIptu || !("needsIptu" in s)) ? (
                <Badge tone="success">Disponível</Badge>
              ) : (
                <Badge>Em preparação</Badge>
              ),
          }))}
        />
      </div>
    </>
  );
}
