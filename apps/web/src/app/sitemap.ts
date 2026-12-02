import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";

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

export default function sitemap(): MetadataRoute.Sitemap {
  // Entidades dinâmicas (vereadores, projetos, licitações…) entram aqui a partir da Fase 2.
  return STATIC.map((p) => ({
    url: `${SITE.url}${p}`,
    changeFrequency: "daily",
    priority: p === "" ? 1 : 0.6,
  }));
}
