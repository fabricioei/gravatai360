/**
 * "Como isto afeta você": explicação fixa, sem IA, do que cada tipo de matéria da Câmara pode fazer na vida
 * do morador. Depende só do tipo da matéria e da etapa em que ela está, dois campos coletados da fonte.
 *
 * O efeito concreto de um projeto de lei (quem é atingido, o que muda) vem de outro lugar: um texto escrito
 * com ajuda de IA e revisado pela equipe (PlainSummary do tipo "billImpact"). Este arquivo não diz nada
 * sobre o conteúdo de cada matéria, só sobre o que o tipo dela permite.
 */
import type { BillStage } from "./legislative";

export type BillFamily =
  | "law" // projeto de lei, lei complementar, lei do Executivo, emenda à Lei Orgânica
  | "amendment" // emenda ou mensagem retificativa a outro projeto
  | "legislativeDecree" // decreto legislativo, resolução: decisões da própria Câmara
  | "request" // requerimento
  | "information" // pedido de informações
  | "suggestion" // indicação
  | "motion" // moção
  | "record"; // ata, correspondência, ofício

export interface BillFamilyInfo {
  /** Nome curto do tipo, para o rótulo da página. */
  label: string;
  /** O que este tipo de matéria é, em uma frase simples. */
  what: string;
  /** Se este tipo pode, por si só, criar ou mudar regras que valem para os moradores. */
  canChangeRules: boolean;
}

export const BILL_FAMILY: Record<BillFamily, BillFamilyInfo> = {
  law: {
    label: "Projeto de lei",
    what: "É uma proposta de lei. Se virar lei, passa a valer para a cidade.",
    canChangeRules: true,
  },
  amendment: {
    label: "Emenda a projeto",
    what: "É uma mudança no texto de outro projeto. Só tem efeito se for aprovada junto com ele.",
    canChangeRules: true,
  },
  legislativeDecree: {
    label: "Decisão da Câmara",
    what: "É uma decisão da própria Câmara, sobre o funcionamento dela ou temas que ela acompanha. Não passa pelo prefeito.",
    canChangeRules: false,
  },
  request: {
    label: "Requerimento",
    what: "É um pedido formal feito por vereador. Não cria lei nem muda regras para os moradores.",
    canChangeRules: false,
  },
  information: {
    label: "Pedido de informações",
    what: "Pede dados ou explicações à Prefeitura. Não muda regras; a resposta pode trazer informações novas.",
    canChangeRules: false,
  },
  suggestion: {
    label: "Indicação",
    what: "É uma sugestão de vereador à Prefeitura. A Prefeitura não é obrigada a seguir.",
    canChangeRules: false,
  },
  motion: {
    label: "Moção",
    what: "É uma manifestação da Câmara, como homenagem, apoio ou protesto. Não muda regras nem serviços.",
    canChangeRules: false,
  },
  record: {
    label: "Registro da Câmara",
    what: "É um registro administrativo, como ata ou correspondência. Não muda nada para os moradores.",
    canChangeRules: false,
  },
};

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** Família da matéria pelo tipo escrito na fonte. null quando o tipo não é reconhecido. */
export function billFamily(kind: string): BillFamily | null {
  const k = norm(kind);
  if (
    /^(emenda (modificativa|aditiva|supressiva|substitutiva|aglutinativa)|subemenda|mensagem retificativa|substitutivo)/.test(
      k,
    )
  )
    return "amendment";
  if (/^(projeto de )?emenda a lei organica/.test(k)) return "law";
  if (/^(projeto de )?(decreto legislativo|resolucao)/.test(k) || /^(pdl|pr)$/.test(k))
    return "legislativeDecree";
  if (/^(projeto de lei|pl|plc|ple|lei)\b/.test(k)) return "law";
  if (/^pedido de informac/.test(k)) return "information";
  if (/^requerimento/.test(k)) return "request";
  if (/^indicac/.test(k)) return "suggestion";
  if (/^mocao/.test(k)) return "motion";
  if (/^(ata|correspondencia|oficio|comunicado|memorando)/.test(k)) return "record";
  return null;
}

/** Se vale pedir à IA a explicação "o que muda para você" (só para o que pode mudar regras). */
export function billCanHaveImpact(kind: string) {
  const f = billFamily(kind);
  return f != null && BILL_FAMILY[f].canChangeRules;
}

const DONE: BillStage[] = ["SANCTIONED", "PUBLISHED"];
const STOPPED: BillStage[] = ["REJECTED", "WITHDRAWN", "ARCHIVED"];

/**
 * Situação em relação à vida do morador, conforme a etapa. Só para tipos que podem mudar regras;
 * para os outros a frase de BILL_FAMILY já basta.
 */
export function billStageEffect(kind: string, stage: BillStage): string | null {
  const f = billFamily(kind);
  if (f !== "law" && f !== "amendment") return null;
  if (DONE.includes(stage))
    return f === "law"
      ? "Já virou lei. O que ela determina vale a partir da data indicada no texto oficial."
      : "O projeto a que esta emenda pertence já virou lei.";
  if (stage === "VETOED") return "Foi vetado pelo prefeito. A Câmara ainda pode derrubar o veto.";
  if (stage === "PARTIALLY_VETOED")
    return "Foi vetado em parte pelo prefeito. O que não foi vetado segue para virar lei.";
  if (STOPPED.includes(stage)) return "Não seguiu adiante. Por enquanto, não muda nada.";
  if (stage === "APPROVED")
    return "Foi aprovado pela Câmara, mas ainda não está valendo: faltam as etapas seguintes até virar lei.";
  return "Ainda é uma proposta em análise. Por enquanto, não muda nada.";
}

export interface BillReference {
  /** Tipo como escrito no texto (ex.: "Projeto de Lei Complementar"). */
  kind: string;
  number: number;
  year: number;
}

/**
 * Projetos citados no tipo ou na ementa (ex.: "Projeto de Lei Complementar nº 06/2026"), para ligar
 * requerimentos e emendas ao projeto de que tratam. Só reconhece citações com número e ano.
 */
export function billReferences(...texts: string[]): BillReference[] {
  const re =
    /\b(Projeto de Lei(?: Complementar| do Executivo| Ordin[áa]ria)?|Projeto de Decreto Legislativo|Projeto de Resolu[çc][ãa]o|PLC|PLE|PL|PDL)\s*(?:n[º°o.]*\s*)?(\d{1,5})\s*\/\s*(\d{4})/gi;
  const out: BillReference[] = [];
  const seen = new Set<string>();
  for (const t of texts) {
    for (const m of t.matchAll(re)) {
      const kind = expandKind(m[1]!);
      const number = Number(m[2]);
      const year = Number(m[3]);
      const key = `${norm(kind)}|${number}|${year}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ kind, number, year });
    }
  }
  return out;
}

/** Nome completo do tipo (ex.: "PLC" vira "Projeto de Lei Complementar"). */
export function expandKind(k: string) {
  const n = norm(k);
  if (n === "plc") return "Projeto de Lei Complementar";
  if (n === "ple") return "Projeto de Lei do Executivo";
  if (n === "pl") return "Projeto de Lei";
  if (n === "pdl") return "Projeto de Decreto Legislativo";
  return k.replace(/\s+/g, " ").trim();
}

/** Se dois tipos escritos de jeitos diferentes são o mesmo (ignora acento e maiúsculas). */
export function sameBillKind(a: string, b: string) {
  return norm(expandKind(a)) === norm(expandKind(b));
}
