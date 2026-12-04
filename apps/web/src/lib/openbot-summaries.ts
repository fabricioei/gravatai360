/**
 * Resumos escritos pelo OpenBot (`g360.resumos/v1`, docs/OPENBOT-ATUALIZACOES.md §Resumos).
 * O agente busca a fila de registros sem resumo e devolve os rascunhos. O portal confere cada um com o mesmo
 * verificador dos rascunhos da OpenAI e guarda como AWAITING_REVIEW: nada vai ao site sem revisão humana.
 * Sem dependência de Next ou do banco, para ser testado isoladamente; a rota passa as funções que leem e gravam.
 */
import {
  BILL_IMPACT_PROMPT,
  OPENBOT_SUMMARY_FORMAT,
  PLAIN_SUMMARY_PROMPT,
  checkSummaryBody,
  summaryBatchSchema,
  summaryReplySchema,
} from "@g360/ai";
import {
  SUMMARY_KINDS,
  isSummaryKind,
  type SummaryKind,
  type SummarySource,
} from "@g360/database/plain-summary";

export const SUMMARY_QUEUE_MAX = 20;

/** Instruções enviadas uma vez por fila (o agente usa a do "modo" de cada item). */
export const SUMMARY_INSTRUCTIONS = {
  resumo: PLAIN_SUMMARY_PROMPT,
  impacto: BILL_IMPACT_PROMPT,
} as const;

export const modeOf = (kind: SummaryKind) => (kind === "billImpact" ? "impacto" : "resumo");

/** Item da fila: o agente recebe só o texto oficial público e devolve o rascunho com o mesmo hash. */
export function queueItem(src: SummarySource, redo = false) {
  return {
    tipo: src.kind,
    id: src.id,
    modo: modeOf(src.kind),
    titulo: src.title,
    tipo_registro: src.kind === "billImpact" ? SUMMARY_KINDS.bill : SUMMARY_KINDS[src.kind],
    texto_oficial: src.text,
    hash: src.hash,
    /** true: já havia rascunho, mas o texto oficial mudou e ele precisa ser refeito. */
    refazer: redo,
  };
}

export type ReplyOutcome = "recebido" | "recusado" | "desatualizado" | "ja_tem_resumo";
export interface ReplyResult {
  tipo: string | null;
  id: string | null;
  situacao: ReplyOutcome;
  problemas: string[];
}

export interface SummaryBatchDeps {
  /** Texto oficial atual do registro (null se não existe ou não está público). */
  loadSource: (kind: SummaryKind, id: string) => Promise<SummarySource | null>;
  /** Resumo que já existe para o registro, se houver. */
  existing: (
    kind: SummaryKind,
    id: string,
  ) => Promise<{ status: string; sourceHash: string } | null>;
  save: (draft: {
    kind: SummaryKind;
    src: SummarySource;
    text: string;
    agent: string;
  }) => Promise<void>;
  /** Quantos rascunhos ainda cabem hoje (teto diário de resumos). */
  room: number;
}

const issueText = (issues: { path: PropertyKey[]; message: string }[]) =>
  issues.map((i) => `${i.path.map(String).join(".") || "item"}: ${i.message}`);

/**
 * Confere o lote. Recusa (sem gravar): formato errado, registro fora da fila, hash diferente do texto
 * oficial atual, resumo já existente (rascunho em revisão ou publicado) e qualquer problema do verificador
 * (número que não está no texto oficial, link, texto longo). O agente pode corrigir e reenviar.
 */
export async function processSummaryBatch(
  body: unknown,
  deps: SummaryBatchDeps,
): Promise<
  | {
      ok: true;
      response: {
        formato: typeof OPENBOT_SUMMARY_FORMAT;
        agente: string;
        resultados: ReplyResult[];
      };
    }
  | { ok: false; problems: string[] }
> {
  const batch = summaryBatchSchema.safeParse(body);
  if (!batch.success) return { ok: false, problems: issueText(batch.error.issues) };
  const { agente, resumos } = batch.data;
  const resultados: ReplyResult[] = [];
  const seen = new Set<string>();
  let room = deps.room;
  for (const raw of resumos) {
    const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
    const rawTipo = typeof r.tipo === "string" ? r.tipo.slice(0, 40) : null;
    const rawId = typeof r.id === "string" ? r.id.slice(0, 64) : null;
    const refuse = (situacao: ReplyOutcome, problemas: string[]) =>
      resultados.push({ tipo: rawTipo, id: rawId, situacao, problemas });

    const parsed = summaryReplySchema.safeParse(raw);
    if (!parsed.success) {
      refuse("recusado", issueText(parsed.error.issues));
      continue;
    }
    const reply = parsed.data;
    if (!isSummaryKind(reply.tipo)) {
      refuse("recusado", [`tipo desconhecido (use ${Object.keys(SUMMARY_KINDS).join(", ")}).`]);
      continue;
    }
    const kind = reply.tipo;
    const key = `${kind}:${reply.id}`;
    if (seen.has(key)) {
      refuse("recusado", ["Registro repetido no lote."]);
      continue;
    }
    seen.add(key);

    const src = await deps.loadSource(kind, reply.id);
    if (!src) {
      refuse("recusado", ["Registro inexistente ou fora do site."]);
      continue;
    }
    if (src.hash !== reply.hash) {
      refuse("desatualizado", [
        "O texto oficial mudou. Busque a fila de novo e refaça o rascunho.",
      ]);
      continue;
    }
    const current = await deps.existing(kind, reply.id);
    // Só substitui rascunho em revisão escrito sobre um texto oficial que já mudou.
    if (current && !(current.status === "AWAITING_REVIEW" && current.sourceHash !== src.hash)) {
      refuse("ja_tem_resumo", [
        "Este registro já tem resumo (em revisão, publicado ou descartado).",
      ]);
      continue;
    }

    const impact = kind === "billImpact";
    const { text, problems } = checkSummaryBody(
      impact ? { pontos: reply.pontos, sem_base: reply.sem_base } : { resumo: reply.resumo },
      {
        kind: SUMMARY_KINDS[impact ? "bill" : kind],
        title: src.title,
        sourceText: src.text,
        mode: impact ? "impact" : "summary",
      },
    );
    if (problems.length) {
      refuse("recusado", problems);
      continue;
    }
    if (room <= 0) {
      refuse("recusado", ["Limite diário de rascunhos atingido. Tente amanhã."]);
      continue;
    }
    await deps.save({ kind, src, text, agent: agente });
    room--;
    resultados.push({ tipo: kind, id: reply.id, situacao: "recebido", problemas: [] });
  }
  return { ok: true, response: { formato: OPENBOT_SUMMARY_FORMAT, agente, resultados } };
}
