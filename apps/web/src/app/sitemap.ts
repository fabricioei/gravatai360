import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";
import { listPublishedForSitemap } from "@/lib/legislative";

const STATIC = [
  "",
  "/politica",
  "/prefeito",
  "/vereadores",
  "/projetos-de-lei",
  "/legislacao",
  "/impostos",
  "/impostos/simulador",
  "/transparencia",
  "/transparencia/receitas",
  "/transparencia/despesas",
  "/licitacoes",
  "/contratos",
  "/obras",
  "/participacao",
  "/minha-voz",
  "/ideias",
  "/meu-bairro",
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
  const fixed: MetadataRoute.Sitemap = STATIC.map((p) => ({
    url: `${SITE.url}${p}`,
    changeFrequency: "daily",
    priority: p === "" ? 1 : 0.6,
  }));
  // Perfis e projetos publicados (sem banco, o sitemap continua com as páginas fixas).
  const { reps, projects } = await listPublishedForSitemap().catch(() => ({
    reps: [],
    projects: [],
  }));
  return [
    ...fixed,
    ...reps.map((r) => ({
      url: `${SITE.url}/representantes/${r.slug}`,
      lastModified: r.updatedAt,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
    ...projects.map((p) => ({
      url: `${SITE.url}/projetos-de-lei/${p.id}`,
      lastModified: p.updatedAt,
      changeFrequency: "weekly" as const,
      priority: 0.5,
    })),
  ];
}
