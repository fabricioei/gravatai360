"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@g360/database";
import {
  CITY_BOX,
  PARTICIPATION_DAILY_LIMIT,
  REPORT_MAX_PHOTOS,
  SUPPORTABLE_REPORT_STATUSES,
  contentSignals,
  hasPermission,
  autoReportTitle,
  reportSchema,
  roundCoord,
} from "@g360/shared";
import { getViewer, safeReturnTo } from "@/lib/authz";
import { recordAudit } from "@/lib/audit";
import { getMunicipality } from "@/lib/data";
import { neighborhoodAt, suggestPlace } from "@/lib/geocode";
import { PhotoError, sanitizePhoto } from "@/lib/photos";
import { findNearbyReports, nextProtocol, reportUrl } from "@/lib/reports";
import { storage } from "@/lib/storage";

export interface ReportFormState {
  ok: boolean;
  message?: string;
  fieldErrors?: Record<string, string>;
  nearby?: { url: string; title: string; distance: number; supports: number }[];
  values?: Record<string, string>;
}

const DAY = 86_400_000;
const TEXT_FIELDS = [
  "category",
  "title",
  "description",
  "locationHint",
  "neighborhoodId",
  "anonymous",
  "lat",
  "lng",
] as const;

async function participant(returnTo: string) {
  const viewer = await getViewer();
  if (!viewer) redirect(`/entrar?retorno=${encodeURIComponent(returnTo)}`);
  if (!hasPermission(viewer.roles, "citizen.participate")) redirect("/acesso-negado");
  return viewer;
}

export async function createReport(prev: ReportFormState, fd: FormData): Promise<ReportFormState> {
  const values: Record<string, string> = {};
  for (const k of TEXT_FIELDS) {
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
  const m = await getMunicipality();
  if (!m) return { ok: false, message: "Município não configurado." };
  const category = await prisma.reportCategoryConfig.findFirst({
    where: { slug: d.category, active: true },
  });
  if (!category) return { ok: false, fieldErrors: { category: "Escolha a categoria." } };
  const title = d.title ?? autoReportTitle(category.name, d.locationHint);
  if (
    d.neighborhoodId &&
    !(await prisma.neighborhood.findFirst({
      where: { id: d.neighborhoodId, municipalityId: m.id },
      select: { id: true },
    }))
  )
    return { ok: false, fieldErrors: { neighborhoodId: "Escolha um bairro da lista." } };

  const recent = await prisma.citizenReport.count({
    where: { userId: viewer.user.id, createdAt: { gte: new Date(Date.now() - DAY) } },
  });
  if (recent >= PARTICIPATION_DAILY_LIMIT.report)
    return {
      ok: false,
      message: `Limite de ${PARTICIPATION_DAILY_LIMIT.report} ocorrências por dia atingido. Tente amanhã.`,
    };

  if (d.lat !== undefined && d.lng !== undefined && !d.confirmNew) {
    const nearby = await findNearbyReports(category.id, d.lat, d.lng);
    if (nearby.length > 0)
      return {
        ok: false,
        message:
          "Já existe uma ocorrência parecida perto deste local. Apoie a que já existe ou, se for outro problema, confirme e envie de novo.",
        nearby: nearby.map((n) => ({
          url: reportUrl(n),
          title: (n.title ?? n.description).slice(0, 160),
          distance: n.distance,
          supports: n.supports,
        })),
      };
  }

  // Sem bairro escolhido, mas com ponto no mapa: usa o polígono oficial que contém o ponto.
  const neighborhoodId =
    d.neighborhoodId ??
    (d.lat !== undefined && d.lng !== undefined
      ? ((await neighborhoodAt(d.lat, d.lng))?.id ?? undefined)
      : undefined);

  const files = fd.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length > REPORT_MAX_PHOTOS)
    return { ok: false, fieldErrors: { photos: `Envie no máximo ${REPORT_MAX_PHOTOS} fotos.` } };
  const processed: Awaited<ReturnType<typeof sanitizePhoto>>[] = [];
  for (const f of files) {
    try {
      processed.push(await sanitizePhoto(f));
    } catch (e) {
      if (e instanceof PhotoError) return { ok: false, fieldErrors: { photos: e.message } };
      throw e;
    }
  }
  const store = storage();
  const removeAll = () =>
    Promise.all(processed.map((p) => store.remove(p.key).catch(() => undefined)));
  let protocol: string;
  try {
    for (const p of processed) await store.put(p.key, p.body, "image/webp");
    protocol = await prisma.$transaction(async (tx) => {
      const proto = await nextProtocol(tx);
      const report = await tx.citizenReport.create({
        data: {
          municipalityId: m.id,
          userId: viewer.user.id,
          protocol: proto,
          category: category.legacyCategory,
          categoryId: category.id,
          title,
          description: d.description,
          locationHint: d.locationHint,
          neighborhoodId: neighborhoodId ?? null,
          anonymous: d.anonymous === "1",
          photoKey: processed[0]?.key ?? null,
          status: "UNDER_MODERATION",
          media: {
            create: processed.map((p, i) => ({
              key: p.key,
              kind: "PHOTO",
              phase: "REPORT",
              sortOrder: i,
              uploadedBy: viewer.user.id,
            })),
          },
          events: { create: { type: "CREATED", actorUserId: viewer.user.id } },
        },
      });
      if (d.lat !== undefined && d.lng !== undefined) {
        await tx.$executeRaw`UPDATE citizen_reports SET location = ST_SetSRID(ST_MakePoint(${d.lng}, ${d.lat}), 4326) WHERE id = ${report.id}`;
      }
      const flags = contentSignals(`${title}\n${d.description}`, d.locationHint).map(
        (s) => s.label,
      );
      if (processed.length)
        flags.push(
          `${processed.length} ${processed.length === 1 ? "foto" : "fotos"}: conferir rostos e placas`,
        );
      if (d.anonymous === "1") flags.push("Pediu anonimato público");
      await tx.moderationItem.create({
        data: {
          targetType: "report",
          targetId: report.id,
          reason: "Nova ocorrência registrada",
          flags,
        },
      });
      return proto;
    });
  } catch (e) {
    await removeAll();
    throw e;
  }
  redirect(`/meu-bairro/ocorrencias/${protocol}?enviado=1`);
}

const supportSchema = z.object({ id: z.string().min(1).max(64) });

export async function toggleReportSupport(fd: FormData) {
  const { id } = supportSchema.parse(Object.fromEntries(fd));
  const found = await prisma.citizenReport.findUnique({
    where: { id },
    select: { id: true, protocol: true },
  });
  const back = safeReturnTo(found ? reportUrl(found) : "/meu-bairro", "/meu-bairro");
  const viewer = await participant(back);
  const r = await prisma.citizenReport.findFirst({
    where: { id, status: { in: [...SUPPORTABLE_REPORT_STATUSES] } },
    select: { userId: true },
  });
  if (!r) throw new Error("A ocorrência não está aberta para apoios.");
  if (r.userId === viewer.user.id) throw new Error("A ocorrência já é sua.");
  const key = { reportId_userId: { reportId: id, userId: viewer.user.id } };
  if (await prisma.reportSupport.findUnique({ where: key }))
    await prisma.reportSupport.delete({ where: key });
  // Chave primária (ocorrência, pessoa): cada conta conta uma vez, e cliques repetidos não somam.
  else
    await prisma.reportSupport
      .create({ data: { reportId: id, userId: viewer.user.id } })
      .catch(() => undefined);
  revalidatePath(back);
  revalidatePath("/meu-bairro");
}

const REOPEN_REASONS = {
  voltou: "O problema voltou",
  nao_resolvido: "Não foi resolvido de verdade",
} as const;
const authorDecisionSchema = z.object({
  id: z.string().min(1).max(64),
  decision: z.enum(["confirm", "reopen"]),
  reason: z.enum(Object.keys(REOPEN_REASONS) as [keyof typeof REOPEN_REASONS]).optional(),
});

/**
 * Quem registrou confirma a solução informada (vira "solução confirmada") ou reabre a ocorrência.
 * O motivo da reabertura vem de uma lista fixa (sem texto livre, então não precisa de moderação).
 */
export async function authorSolutionDecision(fd: FormData) {
  const d = authorDecisionSchema.parse(Object.fromEntries(fd));
  const r = await prisma.citizenReport.findUnique({ where: { id: d.id } });
  if (!r) throw new Error("Ocorrência não encontrada.");
  const url = reportUrl(r);
  const viewer = await participant(url);
  if (r.userId !== viewer.user.id) throw new Error("Só quem registrou pode fazer isso.");
  const now = new Date();
  if (d.decision === "confirm") {
    if (r.status !== "SOLUTION_REPORTED")
      throw new Error("Não há solução informada para confirmar.");
    await prisma.citizenReport.update({
      where: { id: r.id },
      data: {
        status: "RESOLVED",
        resolvedAt: now,
        events: {
          create: {
            type: "SOLUTION_CONFIRMED",
            actorUserId: viewer.user.id,
            body: "Confirmada por quem registrou a ocorrência.",
          },
        },
      },
    });
  } else {
    if (!["SOLUTION_REPORTED", "RESOLVED"].includes(r.status) || !d.reason)
      throw new Error("Escolha o motivo da reabertura.");
    await prisma.citizenReport.update({
      where: { id: r.id },
      data: {
        status: "REOPENED",
        resolvedAt: null,
        reopenCount: { increment: 1 },
        events: {
          create: {
            type: "REOPENED",
            actorUserId: viewer.user.id,
            body: `${REOPEN_REASONS[d.reason]} (informado por quem registrou).`,
          },
        },
      },
    });
  }
  await recordAudit({
    actorId: viewer.user.id,
    action: d.decision === "confirm" ? "report.author_confirm" : "report.author_reopen",
    entityType: "report",
    entityId: r.id,
    before: { status: r.status },
    after: { status: d.decision === "confirm" ? "RESOLVED" : "REOPENED", reason: d.reason ?? null },
  });
  revalidatePath(url);
  revalidatePath("/meu-bairro");
  redirect(url);
}

const placeSchema = z.object({ lat: z.number().finite(), lng: z.number().finite() });

/**
 * Sugere rua e bairro para o ponto escolhido no formulário (a pessoa confirma ou corrige).
 * Só para quem está registrando uma ocorrência; o ponto já chega arredondado (~100 m).
 */
export async function suggestReportPlace(input: { lat: number; lng: number }) {
  const viewer = await getViewer();
  if (!viewer || !hasPermission(viewer.roles, "citizen.participate")) return null;
  const p = placeSchema.safeParse(input);
  if (!p.success) return null;
  const lat = roundCoord(p.data.lat);
  const lng = roundCoord(p.data.lng);
  if (
    lat < CITY_BOX.minLat ||
    lat > CITY_BOX.maxLat ||
    lng < CITY_BOX.minLng ||
    lng > CITY_BOX.maxLng
  )
    return { outside: true as const };
  return { outside: false as const, ...(await suggestPlace(lat, lng)) };
}
