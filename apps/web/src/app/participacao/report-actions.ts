"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@g360/database";
import {
  PARTICIPATION_DAILY_LIMIT,
  PUBLIC_REPORT_STATUSES,
  commentSchema,
  contentSignals,
  hasPermission,
  reportSchema,
} from "@g360/shared";
import { getViewer, safeReturnTo } from "@/lib/authz";
import { getMunicipality } from "@/lib/data";
import { PhotoError, sanitizePhoto } from "@/lib/photos";
import { findNearbyReports } from "@/lib/reports";
import { storage } from "@/lib/storage";

export interface ReportFormState {
  ok: boolean;
  message?: string;
  fieldErrors?: Record<string, string>;
  nearby?: { id: string; description: string; distance: number; supports: number }[];
  values?: Record<string, string>;
}

const DAY = 86_400_000;

async function participant(returnTo: string) {
  const viewer = await getViewer();
  if (!viewer) redirect(`/entrar?retorno=${encodeURIComponent(returnTo)}`);
  if (!hasPermission(viewer.roles, "citizen.participate")) redirect("/acesso-negado");
  return viewer;
}

export async function createReport(prev: ReportFormState, fd: FormData): Promise<ReportFormState> {
  const values: Record<string, string> = {};
  for (const k of ["category", "description", "locationHint"]) {
    const v = fd.get(k);
    if (typeof v === "string") values[k] = v.slice(0, 2000);
  }
  return { ...(await createReportInner(prev, fd)), values };
}

async function createReportInner(_prev: ReportFormState, fd: FormData): Promise<ReportFormState> {
  const viewer = await participant("/meu-bairro/novo");
  const raw = Object.fromEntries([...fd.entries()].filter(([, v]) => typeof v === "string"));
  const parsed = reportSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) {
      const k = String(i.path[0] ?? "form");
      fieldErrors[k] ??= i.message;
    }
    return { ok: false, message: "Revise os campos marcados.", fieldErrors };
  }
  const d = parsed.data;
  const recent = await prisma.citizenReport.count({
    where: { userId: viewer.user.id, createdAt: { gte: new Date(Date.now() - DAY) } },
  });
  if (recent >= PARTICIPATION_DAILY_LIMIT.report)
    return {
      ok: false,
      message: `Limite de ${PARTICIPATION_DAILY_LIMIT.report} registros por dia atingido. Tente amanhã.`,
    };

  if (d.lat !== undefined && d.lng !== undefined && !d.confirmNew) {
    const nearby = await findNearbyReports(d.category, d.lat, d.lng);
    if (nearby.length > 0)
      return {
        ok: false,
        message:
          "Já existe um registro parecido perto deste local. Apoie o que já existe ou, se for outro problema, confirme e envie de novo (a foto precisa ser escolhida outra vez).",
        nearby: nearby.map((n) => ({ ...n, description: n.description.slice(0, 160) })),
      };
  }

  const photo = fd.get("photo");
  let processed: Awaited<ReturnType<typeof sanitizePhoto>> | null = null;
  if (photo instanceof File && photo.size > 0) {
    try {
      processed = await sanitizePhoto(photo);
    } catch (e) {
      if (e instanceof PhotoError) return { ok: false, fieldErrors: { photo: e.message } };
      throw e;
    }
  }
  const m = await getMunicipality();
  if (!m) return { ok: false, message: "Município não configurado." };
  if (processed) await storage().put(processed.key, processed.body, "image/webp");
  let id: string;
  try {
    const report = await prisma.citizenReport.create({
      data: {
        municipalityId: m.id,
        userId: viewer.user.id,
        category: d.category,
        description: d.description,
        locationHint: d.locationHint,
        photoKey: processed?.key ?? null,
        status: "UNDER_MODERATION",
      },
    });
    id = report.id;
    if (d.lat !== undefined && d.lng !== undefined) {
      await prisma.$executeRaw`UPDATE citizen_reports SET location = ST_SetSRID(ST_MakePoint(${d.lng}, ${d.lat}), 4326) WHERE id = ${id}`;
    }
    const flags = contentSignals(d.description, d.locationHint).map((s) => s.label);
    if (processed) flags.push("Com foto: conferir rostos e placas");
    await prisma.moderationItem.create({
      data: { targetType: "report", targetId: id, reason: "Novo problema registrado", flags },
    });
  } catch (e) {
    if (processed)
      await storage()
        .remove(processed.key)
        .catch(() => undefined);
    throw e;
  }
  redirect(`/meu-bairro/problemas/${id}?enviado=1`);
}

const supportSchema = z.object({ id: z.string().min(1).max(64) });

export async function toggleReportSupport(fd: FormData) {
  const { id } = supportSchema.parse(Object.fromEntries(fd));
  const back = safeReturnTo(`/meu-bairro/problemas/${id}`, "/meu-bairro");
  const viewer = await participant(back);
  const r = await prisma.citizenReport.findFirst({
    where: { id, status: { in: ["REGISTERED", "FORWARDED", "ACKNOWLEDGED"] } },
    select: { userId: true },
  });
  if (!r) throw new Error("Registro não está aberto para apoios.");
  if (r.userId === viewer.user.id) throw new Error("O registro já é seu.");
  const key = { reportId_userId: { reportId: id, userId: viewer.user.id } };
  if (await prisma.reportSupport.findUnique({ where: key }))
    await prisma.reportSupport.delete({ where: key });
  else await prisma.reportSupport.create({ data: { reportId: id, userId: viewer.user.id } });
  revalidatePath(back);
  revalidatePath("/meu-bairro");
}

export interface CommentFormState {
  ok: boolean;
  message?: string;
}

/** Comentário em registro público; aparece para os outros só depois da moderação. */
export async function createReportComment(
  _prev: CommentFormState,
  fd: FormData,
): Promise<CommentFormState> {
  const reportId = z.string().min(1).max(64).parse(fd.get("reportId"));
  const back = `/meu-bairro/problemas/${reportId}`;
  const viewer = await participant(back);
  const parsed = commentSchema.safeParse({ body: fd.get("body") ?? "" });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]!.message };
  const r = await prisma.citizenReport.findFirst({
    where: { id: reportId, status: { in: [...PUBLIC_REPORT_STATUSES] } },
    select: { id: true },
  });
  if (!r) return { ok: false, message: "Este registro não aceita comentários." };
  const recent = await prisma.comment.count({
    where: { userId: viewer.user.id, createdAt: { gte: new Date(Date.now() - DAY) } },
  });
  if (recent >= PARTICIPATION_DAILY_LIMIT.comment)
    return { ok: false, message: "Limite diário de comentários atingido. Tente amanhã." };
  const c = await prisma.comment.create({
    data: { userId: viewer.user.id, targetType: "report", targetId: r.id, body: parsed.data.body },
  });
  await prisma.moderationItem.create({
    data: {
      targetType: "comment",
      targetId: c.id,
      reason: "Novo comentário",
      flags: contentSignals(parsed.data.body).map((s) => s.label),
    },
  });
  revalidatePath(back);
  return { ok: true, message: "Comentário enviado. Ele aparece para todos depois da moderação." };
}
