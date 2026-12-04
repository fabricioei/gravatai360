import { applyRate, parseToCents, type Cents } from "./money";

/*
 * Regras dos impostos municipais de Gravataí (páginas /impostos, /impostos/iptu, /impostos/iss,
 * /impostos/itbi e o simulador), lidas no Portal de Legislação do Município (CESPRO) em 04/12/2026.
 *
 *  - Código Tributário: Lei Complementar nº 09, de 18/10/2023 (texto compilado do CESPRO, com a Tabela I
 *    do ISSQN na redação da Lei Complementar nº 13, de 22/05/2026).
 *      IPTU: arts. 175 a 201 e Tabela X. ITBI: arts. 230 a 250. ISSQN: arts. 202 a 229, Tabelas I e II.
 *  - Nova planta de valores, alíquotas menores do IPTU e transição 2027–2030: Lei Complementar nº 16, de
 *    01/12/2026 (arts. 3º e 8º, Anexo II = nova Tabela X). As alíquotas antigas ficam em `previous`, porque a
 *    transição usa o "imposto de referência" calculado com elas (art. 186-A).
 *  - UFM de 2026: Decreto nº 23.819, de 11/12/2025 (R$ 6,5055).
 *  - Parcelas, vencimentos e descontos do IPTU 2027: Decreto nº 24.795, de 02/12/2026.
 *
 * Nada aqui é estimativa nossa: são números da lei. O que for conta do portal (por exemplo, a conversão das
 * faixas em reais) é dito na página.
 *
 * Quando sair a UFM de 2027 (decreto de dezembro, índice "Tributos" do CESPRO), atualize UFM e as fontes.
 * Quando a lei mudar, confira de novo os artigos citados.
 */

const CESPRO = "https://gravatai.cespro.com.br/visualizarDiploma.php?cdMunicipio=7545";

export interface TaxSource {
  label: string;
  url: string;
}

export const TAX_SOURCES = {
  codigo: {
    label: "Código Tributário do Município (Lei Complementar nº 09/2023)",
    url: `${CESPRO}&cdDiploma=20230009&NroLei=009`,
  },
  lc13: {
    label: "Lei Complementar nº 13/2026 (alíquotas do ISS)",
    url: `${CESPRO}&cdDiploma=20260013&NroLei=013`,
  },
  lc16: {
    label: "Lei Complementar nº 16/2026 (nova planta de valores e novas alíquotas do IPTU)",
    url: `${CESPRO}&cdDiploma=20260016&NroLei=016`,
  },
  ufm2026: {
    label: "Decreto nº 23.819/2025 (UFM de 2026)",
    url: `${CESPRO}&cdDiploma=202523819&NroLei=23.819`,
  },
  iptu2027: {
    label: "Decreto nº 24.795/2026 (parcelas e descontos do IPTU 2027)",
    url: `${CESPRO}&cdDiploma=202624795&NroLei=24.795`,
  },
  lei4854: {
    label: "Lei Municipal nº 4.854/2024 (ITBI do Minha Casa Minha Vida Reconstrução)",
    url: `${CESPRO}&cdDiploma=20244854&NroLei=4.854`,
  },
  lc116: {
    label: "Lei Complementar federal nº 116/2003",
    url: "https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp116.htm",
  },
} satisfies Record<string, TaxSource>;

/** Onde o cidadão emite guias e segunda via (autoatendimento oficial da Prefeitura). */
export const TAX_SERVICES = {
  guiasIptu: "https://gravatai.atende.net/autoatendimento/servicos/guias-de-iptu",
  certidao: "https://gravatai.atende.net/autoatendimento/servicos/certidao-negativa-de-debitos",
  autoatendimento: "https://gravatai.atende.net/autoatendimento",
} as const;

/** Data em que as regras desta página foram conferidas na fonte. */
export const TAX_CHECKED_AT = "2026-12-04";

/** Unidade Fiscal Municipal: todos os limites da lei são em UFM. Corrigida todo 1º de janeiro pelo IPCA. */
export const UFM = {
  year: 2026,
  /** R$ por UFM, com as 4 casas do decreto. */
  value: "6.5055",
  source: TAX_SOURCES.ufm2026,
} as const;

/* ----------------------------------------------------------------------------------------------- */
/* IPTU                                                                                            */
/* ----------------------------------------------------------------------------------------------- */

/** Faixa em UFM: a alíquota vale só para a parte do valor venal dentro da faixa (art. 177, §§ 5º e 6º). */
export interface UfmBracket {
  /** Limite superior da faixa em UFM; sem limite na última. */
  upToUfm?: number;
  /** Alíquota decimal como texto (ex.: "0.0015" = 0,15%). */
  rate: string;
}

export type IptuKind =
  | "residencial"
  | "nao_residencial"
  | "terreno_z1"
  | "terreno_z2"
  | "terreno_z3";

export const IPTU_KINDS: {
  key: IptuKind;
  label: string;
  short: string;
  help: string;
  /** Alíquotas a partir de 2027 (LC nº 16/2026). */
  brackets: UfmBracket[];
  /** Alíquotas até 2026 (redação original da LC nº 09/2023), usadas no imposto de referência da transição. */
  previous: UfmBracket[];
  article: string;
}[] = [
  {
    key: "residencial",
    label: "Casa ou apartamento (só moradia)",
    short: "Residencial",
    help: "Imóvel construído usado só como residência.",
    article: "art. 177, § 1º, I",
    brackets: [
      { upToUfm: 4_000, rate: "0.001" },
      { upToUfm: 8_000, rate: "0.002" },
      { upToUfm: 16_000, rate: "0.0025" },
      { upToUfm: 32_000, rate: "0.003" },
      { rate: "0.004" },
    ],
    previous: [
      { upToUfm: 4_000, rate: "0.0015" },
      { upToUfm: 8_000, rate: "0.0035" },
      { upToUfm: 16_000, rate: "0.005" },
      { upToUfm: 32_000, rate: "0.0065" },
      { rate: "0.0085" },
    ],
  },
  {
    key: "nao_residencial",
    label: "Comércio, indústria, serviço ou outro uso",
    short: "Não residencial",
    help: "Imóvel construído com qualquer uso que não seja só moradia.",
    article: "art. 177, § 1º, II",
    brackets: [
      { upToUfm: 4_000, rate: "0.001" },
      { upToUfm: 8_000, rate: "0.002" },
      { upToUfm: 16_000, rate: "0.0025" },
      { upToUfm: 32_000, rate: "0.0035" },
      { rate: "0.004" },
    ],
    previous: [
      { upToUfm: 4_000, rate: "0.0025" },
      { upToUfm: 8_000, rate: "0.004" },
      { upToUfm: 16_000, rate: "0.006" },
      { upToUfm: 32_000, rate: "0.0075" },
      { rate: "0.009" },
    ],
  },
  {
    key: "terreno_z1",
    label: "Terreno sem construção, zona fiscal 1",
    short: "Terreno · zona 1",
    help: "Terreno vazio (ou com obra parada, ruína etc.) na zona fiscal 1.",
    article: "art. 177, § 4º, I",
    brackets: [
      { upToUfm: 8_000, rate: "0.012" },
      { upToUfm: 32_000, rate: "0.014" },
      { rate: "0.015" },
    ],
    previous: [
      { upToUfm: 8_000, rate: "0.03" },
      { upToUfm: 32_000, rate: "0.035" },
      { rate: "0.0375" },
    ],
  },
  {
    key: "terreno_z2",
    label: "Terreno sem construção, zona fiscal 2",
    short: "Terreno · zona 2",
    help: "Terreno vazio na zona fiscal 2.",
    article: "art. 177, § 4º, II",
    brackets: [
      { upToUfm: 8_000, rate: "0.006" },
      { upToUfm: 32_000, rate: "0.007" },
      { rate: "0.008" },
    ],
    previous: [
      { upToUfm: 8_000, rate: "0.0125" },
      { upToUfm: 32_000, rate: "0.0175" },
      { rate: "0.02" },
    ],
  },
  {
    key: "terreno_z3",
    label: "Terreno sem construção, zona fiscal 3",
    short: "Terreno · zona 3",
    help: "Terreno vazio na zona fiscal 3.",
    article: "art. 177, § 4º, III",
    brackets: [
      { upToUfm: 8_000, rate: "0.004" },
      { upToUfm: 32_000, rate: "0.005" },
      { rate: "0.007" },
    ],
    previous: [
      { upToUfm: 8_000, rate: "0.0085" },
      { upToUfm: 32_000, rate: "0.0125" },
      { rate: "0.017" },
    ],
  },
];

export function iptuKind(key: string) {
  return IPTU_KINDS.find((k) => k.key === key);
}

/** Vencimentos do IPTU 2027 (Decreto nº 24.795/2026, art. 1º). Datas no fuso de Brasília. */
export const IPTU_CALENDAR = {
  fiscalYear: 2027,
  source: TAX_SOURCES.iptu2027,
  singlePayment: { until: "2027-01-20", discount: "0.10" },
  installments: [
    "2027-02-10",
    "2027-03-10",
    "2027-04-12",
    "2027-05-10",
    "2027-06-10",
    "2027-07-12",
    "2027-08-10",
    "2027-09-10",
    "2027-10-11",
    "2027-11-10",
  ],
} as const;

/** Desconto do bom pagador (art. 201, II): parcelas todas pagas em dia nos anos anteriores. */
export const IPTU_GOOD_PAYER = [
  { years: 0, label: "Não paguei tudo em dia no ano passado", discount: "0" },
  { years: 1, label: "Paguei tudo em dia no ano passado", discount: "0.05" },
  { years: 2, label: "Paguei tudo em dia nos últimos 2 anos", discount: "0.07" },
  { years: 3, label: "Paguei tudo em dia nos últimos 3 anos", discount: "0.10" },
] as const;

/** Limite das isenções sociais do IPTU (art. 199, III, IV, VI e VII): valor venal até 40.000 UFM. */
export const IPTU_EXEMPTION_LIMIT_UFM = 40_000;

/** R$ de uma quantidade de UFM, em centavos (arredonda meio-para-cima). */
export function ufmToCents(ufm: number, ufmValue: string = UFM.value): Cents {
  return applyRate(BigInt(ufm) * 100n, ufmValue);
}

/** R$ de uma quantidade fracionária de UFM (até 4 casas, como na planta), em centavos. */
export function ufmFractionToCents(ufm: number, ufmValue: string = UFM.value): Cents {
  const scaled = BigInt(Math.round(ufm * 10_000));
  const c = applyRate(scaled * 100n, ufmValue);
  return (c + 5_000n) / 10_000n;
}

/**
 * Resumo da nova Tabela XV (Anexo I da LC nº 16/2026), contado no anexo oficial em 04/12/2026: linhas da
 * tabela (cada lado de cada trecho de logradouro), bairros distintos e preço do m² de terreno em UFM.
 */
export const IPTU_PLANTA_2027 = {
  trechos: 20_585,
  bairros: 246,
  minUfm: 19.2145,
  medianUfm: 91.6148,
  maxUfm: 371.6855,
} as const;

export interface BracketStep {
  fromCents: Cents;
  /** null na última faixa. */
  toCents: Cents | null;
  rate: string;
  /** Parte do valor venal que caiu nesta faixa. */
  baseCents: Cents;
  taxCents: Cents;
}

export interface IptuEstimate {
  kind: IptuKind;
  valorVenalCents: Cents;
  ufmValue: string;
  steps: BracketStep[];
  /** Imposto anual sem nenhum desconto (sem a taxa de coleta de lixo). */
  taxCents: Cents;
  /** Valor venal em UFM (para conferir as isenções), com 2 casas. */
  valorVenalUfm: number;
}

export class TaxInputError extends Error {}

/** Lê um valor em reais digitado pela pessoa ("150.000", "150000,50", "R$ 150.000,00"). */
export function parseReais(input: string | undefined, label: string): Cents {
  const s = (input ?? "").trim();
  if (!s) throw new TaxInputError(`Informe ${label}.`);
  // "150.000" (milhar com ponto, sem vírgula) também é aceito.
  const normalized = /^\d{1,3}(\.\d{3})+$/.test(s.replace(/^R\$\s*/, ""))
    ? s.replace(/^R\$\s*/, "").replace(/\./g, "")
    : s;
  let c: Cents;
  try {
    c = parseToCents(normalized);
  } catch {
    throw new TaxInputError(`Não entendi ${label}. Use só números, como 150.000,00.`);
  }
  if (c <= 0n) throw new TaxInputError(`Não entendi ${label}. Use só números, como 150.000,00.`);
  if (c > 100_000_000_000n) throw new TaxInputError(`Confira ${label}: parece alto demais.`);
  return c;
}

/**
 * Imposto progressivo por faixas: soma das parcelas de cada faixa (art. 177, §§ 5º e 6º; Tabela X).
 * Os limites em UFM viram reais com o valor da UFM informado.
 */
export function progressiveTax(
  valorVenalCents: Cents,
  brackets: UfmBracket[],
  ufmValue: string = UFM.value,
): { steps: BracketStep[]; taxCents: Cents } {
  const steps: BracketStep[] = [];
  let from = 0n;
  let total = 0n;
  for (const b of brackets) {
    if (valorVenalCents <= from) break;
    const to = b.upToUfm === undefined ? null : ufmToCents(b.upToUfm, ufmValue);
    const top = to === null || valorVenalCents < to ? valorVenalCents : to;
    const base = top - from;
    const tax = applyRate(base, b.rate);
    steps.push({ fromCents: from, toCents: to, rate: b.rate, baseCents: base, taxCents: tax });
    total += tax;
    if (to === null) break;
    from = to;
  }
  return { steps, taxCents: total };
}

/**
 * IPTU de um valor venal. `rates: "current"` usa as alíquotas de 2027 em diante (LC nº 16/2026);
 * `"previous"` usa as de até 2026, base do imposto de referência da transição.
 */
export function estimateIptu(
  kind: IptuKind,
  valorVenalCents: Cents,
  ufmValue: string = UFM.value,
  rates: "current" | "previous" = "current",
): IptuEstimate {
  const k = iptuKind(kind);
  if (!k) throw new TaxInputError("Escolha o tipo do imóvel.");
  const brackets = rates === "current" ? k.brackets : k.previous;
  const { steps, taxCents } = progressiveTax(valorVenalCents, brackets, ufmValue);
  const valorVenalUfm = Math.round((Number(valorVenalCents) / 100 / Number(ufmValue)) * 100) / 100;
  return { kind, valorVenalCents, ufmValue, steps, taxCents, valorVenalUfm };
}

/**
 * Transição da nova planta (art. 186-A, incluído pela LC nº 16/2026): se o imposto integral (nova planta +
 * novas alíquotas) for maior que o imposto de referência (planta e alíquotas antigas), o aumento entra aos
 * poucos. Se for menor ou igual, vale o integral já em 2027.
 */
export const IPTU_TRANSITION = [
  { year: 2027, share: "0.25" },
  { year: 2028, share: "0.5" },
  { year: 2029, share: "0.75" },
  { year: 2030, share: "1" },
] as const;

export interface IptuChange {
  /** Nova planta + novas alíquotas (o valor "cheio", que vale a partir de 2030). */
  integral: IptuEstimate;
  /** Planta antiga + alíquotas antigas; null quando a pessoa não informou o valor venal antigo. */
  reference: IptuEstimate | null;
  /** Diferença positiva entre integral e referência (0 quando o imposto cai). */
  increaseCents: Cents;
  /** Imposto de cada ano da transição. Vazio sem o imposto de referência. */
  years: { year: number; share: string; taxCents: Cents }[];
}

export function estimateIptuChange(
  kind: IptuKind,
  newValorVenalCents: Cents,
  oldValorVenalCents: Cents | null,
  ufmValue: string = UFM.value,
): IptuChange {
  const integral = estimateIptu(kind, newValorVenalCents, ufmValue, "current");
  if (oldValorVenalCents === null) {
    return { integral, reference: null, increaseCents: 0n, years: [] };
  }
  const reference = estimateIptu(kind, oldValorVenalCents, ufmValue, "previous");
  const diff = integral.taxCents - reference.taxCents;
  const increaseCents = diff > 0n ? diff : 0n;
  const years = IPTU_TRANSITION.map((t) => ({
    year: t.year,
    share: t.share,
    taxCents:
      increaseCents === 0n
        ? integral.taxCents
        : reference.taxCents + applyRate(increaseCents, t.share),
  }));
  return { integral, reference, increaseCents, years };
}

/** Aplica descontos em sequência sobre o valor (cada um sobre o que sobrou do anterior). */
export function applyDiscounts(
  cents: Cents,
  discounts: string[],
): { afterCents: Cents; parts: { rate: string; cents: Cents }[] } {
  let cur = cents;
  const parts: { rate: string; cents: Cents }[] = [];
  for (const d of discounts) {
    if (d === "0") continue;
    const off = applyRate(cur, d);
    parts.push({ rate: d, cents: off });
    cur -= off;
  }
  return { afterCents: cur, parts };
}

/* ----------------------------------------------------------------------------------------------- */
/* ITBI                                                                                            */
/* ----------------------------------------------------------------------------------------------- */

export const ITBI = {
  /** Alíquota geral (art. 237, II). */
  rate: "0.03",
  /** Parte financiada pelo Sistema Financeiro da Habitação, até o teto do Minha Casa Minha Vida (art. 237, I, a). */
  financedRate: "0.005",
  /** Isenção da primeira aquisição (art. 243): terreno para casa própria até 5.000 UFM; casa própria até 15.000 UFM. */
  firstLandUfm: 5_000,
  firstHomeUfm: 15_000,
  /** Estimativa fiscal vale 90 dias (art. 234, § 2º); guia paga em até 30 dias (art. 240). */
  estimateValidDays: 90,
  payWithinDays: 30,
} as const;

export interface ItbiEstimate {
  baseCents: Cents;
  financedCents: Cents;
  financedTaxCents: Cents;
  restTaxCents: Cents;
  taxCents: Cents;
}

/**
 * ITBI: 0,5% sobre a parte financiada pelo SFH (inclui FGTS usado na compra, § 2º) e 3% sobre o resto.
 * O teto do Minha Casa Minha Vida para a parte de 0,5% não está na lei municipal; a pessoa informa o valor
 * financiado e a página avisa sobre o teto.
 */
export function estimateItbi(baseCents: Cents, financedCents: Cents = 0n): ItbiEstimate {
  if (financedCents < 0n) throw new TaxInputError("Valor financiado inválido.");
  if (financedCents > baseCents)
    throw new TaxInputError("O valor financiado não pode ser maior que o valor do imóvel.");
  const financedTaxCents = applyRate(financedCents, ITBI.financedRate);
  const restTaxCents = applyRate(baseCents - financedCents, ITBI.rate);
  return {
    baseCents,
    financedCents,
    financedTaxCents,
    restTaxCents,
    taxCents: financedTaxCents + restTaxCents,
  };
}

/* ----------------------------------------------------------------------------------------------- */
/* ISS                                                                                             */
/* ----------------------------------------------------------------------------------------------- */

/** Tabela I do ISSQN (redação da LC nº 13/2026), resumida por item da lista de serviços. */
export interface IssGroup {
  item: number;
  title: string;
  /** Alíquota da maioria dos subitens, como texto ("0.035"). */
  rate: string;
  /** Subitens com alíquota diferente da do item. */
  exceptions?: { subitem: string; text: string; rate: string }[];
  /** Observação da própria tabela. */
  note?: string;
}

export const ISS_GROUPS: IssGroup[] = [
  { item: 1, title: "Informática e congêneres", rate: "0.035" },
  { item: 2, title: "Pesquisa e desenvolvimento", rate: "0.035" },
  {
    item: 3,
    title: "Locação e cessão de direito de uso (salões, estruturas, marcas)",
    rate: "0.035",
  },
  {
    item: 4,
    title: "Saúde, assistência médica e congêneres",
    rate: "0.035",
    note: "Subitens 4.01 a 4.22: 2% quando o serviço é prestado ao SUS ou ao ISSEG, como está na tabela; 3,5% nos demais casos.",
  },
  { item: 5, title: "Veterinária", rate: "0.035" },
  {
    item: 6,
    title: "Cuidados pessoais, estética e atividade física (salão, academia, tatuagem)",
    rate: "0.035",
  },
  {
    item: 7,
    title: "Engenharia, arquitetura, construção civil, limpeza e meio ambiente",
    rate: "0.035",
    exceptions: [
      {
        subitem: "7.02",
        text: "Execução de obras de construção civil, hidráulica ou elétrica",
        rate: "0.025",
      },
      { subitem: "7.04", text: "Demolição", rate: "0.04" },
      {
        subitem: "7.05",
        text: "Reparação, conservação e reforma de edifícios, estradas e pontes",
        rate: "0.025",
      },
      { subitem: "7.19", text: "Acompanhamento e fiscalização de obras", rate: "0.04" },
    ],
  },
  {
    item: 8,
    title: "Educação, ensino e treinamento",
    rate: "0.035",
    exceptions: [
      {
        subitem: "8.01",
        text: "Ensino regular pré-escolar, fundamental, médio e superior",
        rate: "0.02",
      },
    ],
  },
  { item: 9, title: "Hospedagem, turismo e viagens", rate: "0.035" },
  {
    item: 10,
    title: "Intermediação e agenciamento",
    rate: "0.035",
    exceptions: [
      {
        subitem: "10.01 a 10.05",
        text: "Corretagem de câmbio, seguros, cartões, planos de saúde e previdência, títulos, leasing, franquia, factoring e bens móveis ou imóveis",
        rate: "0.05",
      },
    ],
  },
  { item: 11, title: "Guarda, estacionamento, armazenamento e vigilância", rate: "0.035" },
  {
    item: 12,
    title: "Diversões, lazer e entretenimento (shows, cinema, festas, feiras)",
    rate: "0.05",
  },
  { item: 13, title: "Fonografia, fotografia, cinematografia e reprografia", rate: "0.035" },
  {
    item: 14,
    title: "Serviços sobre bens de terceiros (conserto, manutenção, oficinas)",
    rate: "0.035",
  },
  { item: 15, title: "Bancos e serviços financeiros", rate: "0.05" },
  {
    item: 16,
    title: "Transporte municipal",
    rate: "0.035",
    exceptions: [
      { subitem: "16.01", text: "Transporte coletivo municipal de passageiros", rate: "0.01" },
    ],
  },
  {
    item: 17,
    title: "Apoio técnico, administrativo, jurídico, contábil e comercial",
    rate: "0.035",
    exceptions: [
      { subitem: "17.05", text: "Fornecimento de mão de obra, inclusive temporária", rate: "0.05" },
      { subitem: "17.23", text: "Assessoria e cobrança ligadas a factoring", rate: "0.05" },
    ],
  },
  { item: 18, title: "Regulação de sinistros e riscos de seguros", rate: "0.035" },
  { item: 19, title: "Loterias, bingos, apostas e títulos de capitalização", rate: "0.05" },
  {
    item: 20,
    title: "Portos, aeroportos e terminais",
    rate: "0.05",
    exceptions: [
      {
        subitem: "20.03",
        text: "Terminais rodoviários, ferroviários e metroviários",
        rate: "0.035",
      },
    ],
  },
  { item: 21, title: "Cartórios (registros públicos e notariais)", rate: "0.05" },
  { item: 22, title: "Exploração de rodovia com pedágio", rate: "0.05" },
  { item: 23, title: "Programação e comunicação visual, desenho industrial", rate: "0.035" },
  { item: 24, title: "Chaveiros, carimbos, placas, banners e adesivos", rate: "0.035" },
  { item: 25, title: "Serviços funerários", rate: "0.035" },
  { item: 26, title: "Entregas, correspondências e courier", rate: "0.035" },
  { item: 27, title: "Assistência social", rate: "0.035" },
  { item: 28, title: "Avaliação de bens e serviços", rate: "0.035" },
  { item: 29, title: "Biblioteconomia", rate: "0.035" },
  { item: 30, title: "Biologia, biotecnologia e química", rate: "0.035" },
  {
    item: 31,
    title: "Serviços técnicos (edificações, eletrônica, mecânica, telecomunicações)",
    rate: "0.035",
  },
  { item: 32, title: "Desenhos técnicos", rate: "0.035" },
  { item: 33, title: "Despachantes e desembaraço aduaneiro", rate: "0.035" },
  { item: 34, title: "Investigação particular", rate: "0.035" },
  { item: 35, title: "Jornalismo, assessoria de imprensa e relações públicas", rate: "0.035" },
  { item: 36, title: "Meteorologia", rate: "0.035" },
  { item: 37, title: "Artistas, atletas e modelos", rate: "0.035" },
  { item: 38, title: "Museologia", rate: "0.035" },
  { item: 39, title: "Ourivesaria e lapidação", rate: "0.035" },
  { item: 40, title: "Obras de arte sob encomenda", rate: "0.035" },
];

/** ISS fixo mensal de quem trabalha por conta própria (Tabela II), em UFM por mês. */
export const ISS_FIXED = [
  { group: 1, label: "Profissional autônomo de nível superior (profissional liberal)", ufm: 20 },
  {
    group: 2,
    label: "Profissional de nível técnico, representante, agente ou comissionado",
    ufm: 15,
  },
  { group: 3, label: "Sociedade de profissionais (por profissional habilitado)", ufm: 35 },
] as const;

/** "0.035" → "3,5%". */
export function formatRate(rate: string): string {
  return `${(Number(rate) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 4 })}%`;
}
