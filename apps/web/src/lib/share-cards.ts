import "server-only";
import type { Metadata } from "next";
import { OFFICE_LABEL, PRICE_RULES } from "@g360/shared";
import { formatShortBRL } from "@/components/home/hero";
import { getRepresentativeProfile, getSessionDay } from "@/lib/legislative";
import { scoreLabel, sessionDayLabel, sessionKindsLabel } from "@/lib/session-labels";
import { getPayrollOverview, periodLabel } from "@/lib/payroll";
import { listPriceAlerts, summarizePriceAlerts } from "@/lib/procurement";
import { clip, type ShareCard } from "@/lib/share-card";
import { SITE } from "@/lib/site";

/**
 * Cartões de prévia por seção do site. A chave vira o endereço da imagem (/imagem/<chave>); só chaves
 * desta lista existem, e o texto nunca vem do endereço.
 */
type CardSpec = { path: string; build: () => Promise<ShareCard> };

const ITACOLOMI = {
  file: "fotos/itacolomi-og.jpg",
  credit: "Foto: Danielgp / Wikimedia Commons, CC BY-SA 4.0",
};

const plain = (
  path: string,
  kicker: string,
  title: string,
  subtitle: string,
  source: string,
): CardSpec => ({
  path,
  build: async () => ({ kicker, title, subtitle, source }),
});

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const pct = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });

export const SECTION_CARDS = {
  inicio: {
    path: "/",
    build: async () => ({
      kicker: "Independente · apartidário · gratuito",
      title: "A cidade, do seu lado.",
      subtitle:
        "Como cada vereador votou, para onde vai o dinheiro e o que acontece no seu bairro. Sempre com a fonte oficial.",
      source: "Câmara Municipal, Tesouro Nacional e TCE-RS",
      photo: ITACOLOMI,
    }),
  },
  precos: {
    path: "/licitacoes/precos",
    build: async () => {
      const [list, sum] = await Promise.all([
        listPriceAlerts({ page: 1 }).catch(() => null),
        summarizePriceAlerts({}).catch(() => null),
      ]);
      const top = list?.rows[0];
      const figures = [];
      if (list?.total)
        figures.push({ label: "Itens acima da referência", value: String(list.total) });
      if (top?.awardedUnit && top.priceReference)
        figures.push(
          { label: "Pago em Gravataí", value: brl.format(top.awardedUnit) },
          { label: "Mediana no RS", value: brl.format(top.priceReference.median) },
        );
      return {
        kicker: "Compras da Prefeitura e da Câmara",
        title: top
          ? `${clip(
              top.description
                .replace(/\(conforme termo de refer[eê]ncia\)/i, "")
                .trim()
                .replace(/\.$/, ""),
              50,
            )}: +${pct.format(top.pricePct ?? 0)}% acima da referência`
          : "Preços acima da referência",
        subtitle: sum?.excess
          ? `Itens pelo menos ${PRICE_RULES.minAbovePct}% acima da mediana de outros órgãos do RS. Diferença estimada: ${formatShortBRL(sum.excess)}.`
          : `Itens pelo menos ${PRICE_RULES.minAbovePct}% acima da mediana de outros órgãos do RS.`,
        figures,
        note: "Preço acima da mediana não é prova de irregularidade: confira a base de cada item.",
        source: "LicitaCon (TCE-RS)",
      };
    },
  },
  folha: {
    path: "/folha",
    build: async () => {
      const p = await getPayrollOverview().catch(() => null);
      const monthly = p?.monthlyTotal ?? p?.prefeitura?.cost.monthlyAverage ?? null;
      return {
        kicker: "Folha de pagamento",
        title: "Quanto custa a máquina pública de Gravataí",
        subtitle:
          "Gasto mensal com pessoal e quanto a lei fixa para cada cargo, do prefeito ao professor.",
        figures:
          monthly !== null && p?.prefeitura
            ? [
                {
                  label: `${p.samePeriod ? "Prefeitura + Câmara" : "Prefeitura"} · por mês`,
                  value: formatShortBRL(monthly),
                },
              ]
            : [],
        note: p?.prefeitura ? `Média de ${periodLabel(p.prefeitura.cost)}` : null,
        source: "RGF, Tesouro Nacional",
      };
    },
  },
  "ao-vivo": plain(
    "/ao-vivo",
    "Câmara de Vereadores de Gravataí",
    "Câmara ao vivo",
    "Acompanhe a sessão pela transmissão oficial e veja, ao lado, o que está sendo votado.",
    "Câmara Municipal de Gravataí",
  ),
  sessoes: plain(
    "/camara/sessoes",
    "Câmara de Gravataí",
    "O que a Câmara decidiu, sessão a sessão",
    "O que foi votado, quem votou contra e quem estava presente em cada sessão.",
    "Câmara Municipal de Gravataí",
  ),
  politica: plain(
    "/politica",
    "Quem governa",
    "Prefeito, vereadores e Câmara",
    "Quem são, o que propõem, como votam e se vão às sessões. Com o registro oficial de cada voto.",
    "Câmara Municipal e TSE",
  ),
  vereadores: plain(
    "/vereadores",
    "Câmara de Gravataí",
    "Os vereadores de Gravataí",
    "Presença nas sessões, votos nominais, projetos e canais oficiais de cada mandato.",
    "Câmara Municipal e TSE",
  ),
  "projetos-de-lei": plain(
    "/projetos-de-lei",
    "Câmara de Gravataí",
    "Projetos de lei e votações",
    "O que está em tramitação, quem propôs e como cada vereador votou.",
    "Câmara Municipal de Gravataí",
  ),
  impostos: plain(
    "/impostos",
    "Meus impostos",
    "IPTU, ISS e ITBI em linguagem simples",
    "Quem paga, como é calculado, quando vence e quanto a cidade arrecada.",
    "Prefeitura de Gravataí e Tesouro Nacional",
  ),
  iptu: plain(
    "/impostos/iptu",
    "Meus impostos",
    "IPTU de Gravataí: o que muda",
    "Como o imposto da casa e do terreno é calculado, a nova planta de valores e o simulador.",
    "Legislação municipal",
  ),
  simulador: plain(
    "/impostos/simulador",
    "Meus impostos",
    "Simule o seu IPTU",
    "Veja uma estimativa a partir dos dados do seu imóvel, com a regra da lei explicada passo a passo.",
    "Legislação municipal",
  ),
  transparencia: plain(
    "/transparencia",
    "Dinheiro público",
    "Para onde vai o dinheiro de Gravataí",
    "Receitas, despesas, licitações, contratos e pagamentos, com o relatório oficial de cada número.",
    "SICONFI, PNCP e TCE-RS",
  ),
  licitacoes: plain(
    "/licitacoes",
    "Dinheiro público",
    "O que a Prefeitura compra, de quem e por quanto",
    "Licitações e itens comprados, com o preço comparado ao de outros órgãos do RS.",
    "PNCP e LicitaCon (TCE-RS)",
  ),
  contratos: plain(
    "/contratos",
    "Dinheiro público",
    "Contratos da Prefeitura e da Câmara",
    "Quem foi contratado, para quê, por quanto e até quando.",
    "LicitaCon (TCE-RS)",
  ),
  "meu-bairro": plain(
    "/meu-bairro",
    "Meu Bairro, Minha Voz",
    "Viu um problema no bairro? Mostre aqui.",
    "Buraco, luz apagada, lixo: registre com foto, junte apoio dos vizinhos e acompanhe cada etapa.",
    "registros dos moradores, com moderação",
  ),
  "minha-voz": plain(
    "/minha-voz",
    "Participação",
    "Pergunte ao seu vereador",
    "Faça perguntas a vereadores e ao prefeito, apoie as de outras pessoas e acompanhe as respostas.",
    "perguntas dos moradores, com moderação",
  ),
  participacao: plain(
    "/participacao",
    "Participação",
    "Dê sua opinião sobre Gravataí",
    "Opiniões, ideias, perguntas e problemas do bairro, num só lugar.",
    "participação dos moradores, com moderação",
  ),
  legislacao: plain(
    "/legislacao",
    "Leis da cidade",
    "Leis e decretos de Gravataí",
    "Busque as leis municipais em linguagem simples, com o texto oficial.",
    "Portal de Legislação do município",
  ),
} satisfies Record<string, CardSpec>;

export type SectionCardKey = keyof typeof SECTION_CARDS;

/**
 * Metadados de compartilhamento de uma página: título e descrição próprios na prévia (sem isso, o WhatsApp
 * mostrava o título do site em todas as páginas) e a imagem do cartão.
 */
export function shareMetadata(m: {
  title: string;
  description: string;
  path: string;
  image: string;
  imageAlt?: string;
  type?: "website" | "article" | "profile";
}): Pick<Metadata, "openGraph" | "twitter"> {
  const image = { url: m.image, width: 1200, height: 630, alt: m.imageAlt ?? m.title };
  return {
    openGraph: {
      type: m.type ?? "website",
      locale: "pt_BR",
      siteName: SITE.name,
      title: m.title,
      description: m.description,
      url: m.path,
      images: [image],
    },
    twitter: {
      card: "summary_large_image",
      title: m.title,
      description: m.description,
      images: [m.image],
    },
  };
}

/** Acrescenta aos metadados de uma seção a prévia com título, descrição e cartão próprios. */
export function withShare<M extends Metadata & { title: string; description: string }>(
  key: SectionCardKey,
  meta: M,
): Metadata {
  return {
    ...meta,
    ...shareMetadata({
      title: `${meta.title} · ${SITE.name}`,
      description: meta.description,
      path: SECTION_CARDS[key].path,
      image: `/imagem/${key}`,
    }),
  };
}

/** Cartão do perfil de vereador ou prefeito: partido, presença e votos registrados. */
export async function representativeCard(slug: string): Promise<ShareCard | null> {
  const p = await getRepresentativeProfile(slug).catch(() => null);
  if (!p) return null;
  const { rep, stats } = p;
  const term = rep.terms.find((t) => t.isActive) ?? rep.terms[0];
  const figures = [];
  if (stats.sessions)
    figures.push({
      label: "Presença nas sessões",
      value: `${pct.format((stats.present / stats.sessions) * 100)}%`,
    });
  if (stats.totalVotes)
    figures.push({ label: "Votos registrados", value: String(stats.totalVotes) });
  if (stats.authored) figures.push({ label: "Projetos de autoria", value: String(stats.authored) });
  return {
    kicker: [term ? OFFICE_LABEL[term.office] : "Representante", term?.party?.acronym, "Gravataí"]
      .filter(Boolean)
      .join(" · "),
    title: rep.ballotName,
    subtitle: "Como votou, se foi às sessões e o que propôs, com o registro oficial de cada dado.",
    figures,
    note: stats.sessions
      ? `Presença: ${stats.present} de ${stats.sessions} sessões já importadas da Câmara.`
      : null,
    source: "Câmara Municipal de Gravataí e TSE",
    updatedAt: rep.updatedAt,
  };
}

/** Cartão de um dia de sessão: quantas votações, quantas com voto contrário e a presença. */
export async function sessionDayCard(day: string): Promise<ShareCard | null> {
  const s = await getSessionDay(day).catch(() => null);
  if (!s) return null;
  const total = s.present.length + s.absent.length;
  const first = s.divided[0];
  const figures = [
    { label: "Votações nominais", value: String(s.ballots.length) },
    { label: "Com votos contrários", value: String(s.divided.length) },
  ];
  if (total) figures.push({ label: "Presentes", value: `${s.present.length} de ${total}` });
  return {
    kicker: `Câmara de Gravataí · ${sessionKindsLabel(s.sessions.map((x) => x.kind))}`,
    title: `O que a Câmara decidiu em ${sessionDayLabel(s.day, false)}`,
    subtitle: first
      ? `${first.project.kind} ${first.project.number}/${first.project.year} teve ${scoreLabel(first.votes.map((v) => v.choice))}: ${first.project.summary}`
      : s.ballots.length
        ? "Todas as votações nominais do dia foram sem votos contrários."
        : "Presença dos vereadores no dia.",
    figures,
    source: "Câmara Municipal de Gravataí",
  };
}
