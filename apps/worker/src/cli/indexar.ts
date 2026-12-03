/**
 * Atualiza o índice da busca por significado uma vez, fora do agendamento.
 *
 *   pnpm indexar             # mostra quantos registros faltam indexar, sem chamar a API
 *   pnpm indexar --gravar    # chama a API de embeddings da OpenAI e grava (até SEMANTIC_INDEX_LIMIT)
 *
 * Precisa de OPENAI_API_KEY. Só dados oficiais públicos são enviados (nunca conteúdo de cidadãos).
 */
import "dotenv/config";
import { prisma } from "@g360/database";
import { embeddingCoverage, pendingEmbeddings } from "@g360/database/semantic";
import { runSemanticIndex, semanticIndexConfig } from "../processors/semantic";

const write = process.argv.includes("--gravar");
const cfg = semanticIndexConfig();
if (!cfg) {
  console.error(
    "Busca por significado desligada: falta OPENAI_API_KEY (ou SEMANTIC_SEARCH_ENABLED=false).",
  );
  process.exit(2);
}
const hideDemo = process.env.NODE_ENV === "production";
try {
  if (!write) {
    const pending = await pendingEmbeddings(prisma, { model: cfg.model, limit: 5000, hideDemo });
    const byKind: Record<string, number> = {};
    for (const p of pending) byKind[p.kind] = (byKind[p.kind] ?? 0) + 1;
    process.stdout.write(
      `${JSON.stringify({ modelo: cfg.model, faltam: pending.length, porTipo: byKind }, null, 2)}\n`,
    );
    console.error("Simulação: nada foi enviado. Use --gravar para indexar.");
  } else {
    const r = await runSemanticIndex();
    const coverage = await embeddingCoverage(prisma, { model: cfg.model, hideDemo });
    process.stdout.write(`${JSON.stringify({ ...r, cobertura: coverage }, null, 2)}\n`);
  }
} catch (e) {
  console.error(`Falhou: ${e instanceof Error ? e.message : String(e)}`);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
