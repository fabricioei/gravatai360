import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";
import { campaignPublished } from "@/lib/resgate";
import { listPublishedForSitemap, listSessionDays } from "@/lib/legislative";
import { listProcurementsForSitemap } from "@/lib/procurement";
import { listNeighborhoods, listReportsForSitemap } from "@/lib/reports";

const STATIC = [
  "",
  "/politica",
  "/prefeito",
  "/vereadores",
  "/ao-vivo",
  "/camara/sessoes",
  "/projetos-de-lei",
  "/legislacao",
  "/impostos",
  "/impostos/simulador",
  "/impostos/iptu",
  "/impostos/iptu/o-que-muda",
  "/impostos/iptu/planta",
  "/impostos/iss",
  "/impostos/itbi",
  "/transparencia",
  "/transparencia/execucao-orcamentaria",
  "/transparencia/receitas",
  "/transparencia/despesas",
  "/transparencia/pagamentos",
  "/licitacoes",
  "/contratos",
  "/obras",
  "/participacao",
  "/minha-voz",
  "/ideias",
  "/consultas",
  "/meu-bairro",
  "/meu-bairro/metodologia",
  "/resgate-voluntario",
  "/resgate-voluntario/documentos",
  "/resgate-voluntario/relatorio",
  "/indicadores",
  "/comparar-cidades",
  "/noticias",
  "/ia",
  "/sobre",
  "/metodologia",
  "/fontes",
  "/status",
  "/correcoes",
  "/privacidade",
  "/termos",
];

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const rescueOn = await campaignPublished();
  const fixed: MetadataRoute.Sitemap = STATIC.filter(
    (p) => rescueOn || !p.startsWith("/resgate-voluntario"),
  ).map((p) => ({
    url: `${SITE.url}${p}`,
    changeFrequency: "daily",
    priority: p === "" ? 1 : 0.6,
  }));
  // Perfis e projetos publicados (sem banco, o sitemap continua com as páginas fixas).
  const { reps, projects } = await listPublishedForSitemap().catch(() => ({
    reps: [],
    projects: [],
  }));
  const { procurements, contracts } = await listProcurementsForSitemap().catch(() => ({
    procurements: [],
    contracts: [],
  }));
  const reports = await listReportsForSitemap().catch(() => []);
  const bairros = await listNeighborhoods().catch(() => []);
  const sessionDays = await listSessionDays().catch(() => []);
  return [
    ...fixed,
    ...bairros.map((n) => ({
      url: `${SITE.url}/meu-bairro/${n.slug}`,
      changeFrequency: "daily" as const,
      priority: 0.5,
    })),
    ...reports.map((r) => ({
      url: `${SITE.url}/meu-bairro/ocorrencias/${r.protocol}`,
      lastModified: r.updatedAt,
      changeFrequency: "daily" as const,
      priority: 0.5,
    })),
    ...procurements.map((p) => ({
      url: `${SITE.url}/licitacoes/${p.id}`,
      lastModified: p.updatedAt,
      changeFrequency: "weekly" as const,
      priority: 0.4,
    })),
    ...contracts.map((c) => ({
      url: `${SITE.url}/contratos/${c.id}`,
      lastModified: c.collectedAt,
      changeFrequency: "weekly" as const,
      priority: 0.4,
    })),
    ...sessionDays.map((d) => ({
      url: `${SITE.url}/camara/sessoes/${d.day}`,
      changeFrequency: "weekly" as const,
      priority: 0.6,
    })),
    ...reps.map((r) => ({
      url: `${SITE.url}/representantes/${r.slug}`,
      lastModified: r.updatedAt,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
    ...projects.map((p) => ({
      url: `${SITE.url}${p.path}`,
      lastModified: p.updatedAt,
      changeFrequency: "weekly" as const,
      priority: 0.5,
    })),
  ];
}
