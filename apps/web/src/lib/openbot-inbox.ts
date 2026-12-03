/**
 * Entrada do OpenBot (`g360.openbot/v1`): autenticação por token próprio e processamento do lote.
 * Sem dependência de Next ou do banco, para ser testado isoladamente; a rota passa a função que grava.
 */
import { createHash, timingSafeEqual } from "node:crypto";
import {
  OPENBOT_FORMAT,
  submissionBatchSchema,
  submissionItemSchema,
  verifySubmission,
  type SubmissionItem,
} from "@g360/ai";
import type { InboxItem, ReceiveResult } from "@g360/database/agent-inbox";

/** Compara o cabeçalho Authorization com o token sem vazar tempo de comparação. */
export function bearerMatches(header: string | null, token: string | undefined) {
  if (!token || token.length < 32 || !header) return false;
  const m = /^Bearer\s+(\S+)$/.exec(header.trim());
  if (!m) return false;
  const a = createHash("sha256").update(m[1]!).digest();
  const b = createHash("sha256").update(token).digest();
  return timingSafeEqual(a, b);
}

export type ItemOutcome = ReceiveResult | "recusado";
export interface ItemResult {
  id: string | null;
  situacao: ItemOutcome;
  problemas: string[];
}

export interface BatchResponse {
  formato: typeof OPENBOT_FORMAT;
  agente: string;
  resultados: ItemResult[];
}

export function toInboxItem(
  item: SubmissionItem,
  occurredAt: Date,
  sourceKind: "official" | "press",
): InboxItem {
  return {
    externalId: item.id,
    type: item.tipo === "nota" ? "note" : "suggestion",
    topic: item.assunto,
    title: item.titulo,
    summary: item.resumo,
    sourceUrl: new URL(item.fonte.url).toString(),
    sourceName: item.fonte.nome,
    sourceKind,
    occurredAt,
    excerpts: item.trechos,
    reference: item.referencia ?? null,
    suggestion: item.sugestao ?? null,
  };
}

const issueText = (issues: { path: PropertyKey[]; message: string }[]) =>
  issues.map((i) => `${i.path.map(String).join(".") || "item"}: ${i.message}`);

/**
 * Valida o lote; cada item é conferido sozinho, então um item ruim não derruba os outros.
 * `room` é quantos itens ainda cabem (limite diário e fila de revisão); o excedente é recusado.
 */
export async function processBatch(
  body: unknown,
  deps: {
    receive: (agent: string, item: InboxItem) => Promise<ReceiveResult>;
    room: number;
    blockedHosts?: string[];
    now?: Date;
  },
): Promise<{ ok: true; response: BatchResponse } | { ok: false; problems: string[] }> {
  const batch = submissionBatchSchema.safeParse(body);
  if (!batch.success) return { ok: false, problems: issueText(batch.error.issues) };
  const { agente, itens } = batch.data;
  const resultados: ItemResult[] = [];
  const seen = new Set<string>();
  let room = deps.room;
  for (const raw of itens) {
    const rawId =
      raw && typeof raw === "object" && typeof (raw as { id?: unknown }).id === "string"
        ? (raw as { id: string }).id.slice(0, 120)
        : null;
    const parsed = submissionItemSchema.safeParse(raw);
    if (!parsed.success) {
      resultados.push({
        id: rawId,
        situacao: "recusado",
        problemas: issueText(parsed.error.issues),
      });
      continue;
    }
    const item = parsed.data;
    if (seen.has(item.id)) {
      resultados.push({ id: item.id, situacao: "recusado", problemas: ["id repetido no lote."] });
      continue;
    }
    seen.add(item.id);
    const check = verifySubmission(item, { blockedHosts: deps.blockedHosts, now: deps.now });
    if (!check.ok || !check.occurredAt) {
      resultados.push({ id: item.id, situacao: "recusado", problemas: check.problems });
      continue;
    }
    if (room <= 0) {
      resultados.push({
        id: item.id,
        situacao: "recusado",
        problemas: [
          "Limite de envios atingido (diário ou fila de revisão cheia). Tente mais tarde.",
        ],
      });
      continue;
    }
    const situacao = await deps.receive(
      agente,
      toInboxItem(item, check.occurredAt, check.sourceKind),
    );
    if (situacao === "recebido") room--;
    resultados.push({ id: item.id, situacao, problemas: [] });
  }
  return { ok: true, response: { formato: OPENBOT_FORMAT, agente, resultados } };
}
