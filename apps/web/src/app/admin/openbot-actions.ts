"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { verifySubmission } from "@g360/ai";
import { prisma } from "@g360/database";
import { closeSubmission, publishNote, withdrawNote } from "@g360/database/agent-inbox";
import { recordAudit } from "@/lib/audit";
import { authorizeAction, clientIp } from "@/lib/admin-auth";

function refresh() {
  revalidatePath("/admin/openbot");
  revalidatePath("/noticias");
  revalidatePath("/");
}

const id = z.string().min(1).max(64);
const note = z.string().trim().max(500).optional();

const reviewSchema = z.object({
  id,
  title: z.string().trim().min(10).max(140),
  summary: z.string().trim().min(40).max(1200),
  decision: z.enum(["publish", "reject"]),
  note,
});

/**
 * Revisão de uma nota do OpenBot. Publicar exige `content.publish` e passa de novo pelo verificador com o
 * texto editado: número que não está nos trechos da fonte ou cópia do texto bloqueiam a publicação.
 */
export async function reviewNote(fd: FormData) {
  const input = reviewSchema.parse(Object.fromEntries(fd));
  const viewer =
    input.decision === "publish"
      ? await authorizeAction("content.edit", "content.publish")
      : await authorizeAction("content.edit");
  const s = await prisma.agentSubmission.findUnique({ where: { id: input.id } });
  if (!s || s.status !== "pending") throw new Error("Item já revisado ou inexistente.");

  if (input.decision === "reject") {
    await closeSubmission(prisma, s.id, viewer.user.id, "rejected", input.note);
    await recordAudit({
      actorId: viewer.user.id,
      action: "openbot.reject",
      entityType: "agent_submission",
      entityId: s.id,
      after: { note: input.note ?? null },
      ip: await clientIp(),
    });
    return refresh();
  }

  const check = verifySubmission(
    {
      id: s.externalId,
      tipo: "nota",
      assunto: "cidade",
      titulo: input.title,
      resumo: input.summary,
      data: s.occurredAt.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }),
      fonte: {
        url: s.sourceUrl,
        nome: s.sourceName,
        tipo: s.sourceKind === "official" ? "oficial" : "imprensa",
      },
      trechos: s.excerpts,
    },
    // As regras de data valem na entrada; aqui só conferimos texto, números e fonte.
    { now: s.occurredAt },
  );
  if (!check.ok) {
    // Volta para a fila com o aviso; o texto editado não é salvo (a pessoa corrige e publica de novo).
    const msg = `Corrija antes de publicar: ${check.problems.join(" ")}`.slice(0, 600);
    redirect(`/admin/openbot?problema=${encodeURIComponent(msg)}&item=${s.id}#nota-${s.id}`);
  }
  const r = await publishNote(prisma, s.id, viewer.user.id, {
    title: input.title,
    summary: input.summary,
  });
  await recordAudit({
    actorId: viewer.user.id,
    action: "openbot.publish",
    entityType: "agent_submission",
    entityId: s.id,
    before: r.before,
    after: { title: input.title, summary: input.summary, newsArticleId: r.articleId },
    ip: await clientIp(),
  });
  refresh();
}

const closeSchema = z.object({ id, decision: z.enum(["resolved", "rejected"]), note });

/** Sugestão de atualização: marcar como tratada (a mudança foi feita pela importação/painel) ou recusar. */
export async function closeSuggestion(fd: FormData) {
  const viewer = await authorizeAction("content.edit");
  const input = closeSchema.parse(Object.fromEntries(fd));
  await closeSubmission(prisma, input.id, viewer.user.id, input.decision, input.note);
  await recordAudit({
    actorId: viewer.user.id,
    action: `openbot.${input.decision === "resolved" ? "resolve" : "reject"}`,
    entityType: "agent_submission",
    entityId: input.id,
    after: { note: input.note ?? null },
    ip: await clientIp(),
  });
  refresh();
}

/** Tira do ar uma nota publicada (a notícia fica arquivada, com histórico na auditoria). */
export async function withdrawPublishedNote(fd: FormData) {
  const viewer = await authorizeAction("content.publish");
  const input = z.object({ id, note }).parse(Object.fromEntries(fd));
  await withdrawNote(prisma, input.id, viewer.user.id, input.note);
  await recordAudit({
    actorId: viewer.user.id,
    action: "openbot.withdraw",
    entityType: "agent_submission",
    entityId: input.id,
    after: { note: input.note ?? null },
    ip: await clientIp(),
  });
  refresh();
}
