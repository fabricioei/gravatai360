import { prisma } from "@g360/database";
import { PUBLIC_REPORT_STATUSES, hasPermission } from "@g360/shared";
import { getViewer } from "@/lib/authz";
import { storage } from "@/lib/storage";

/** Serve a foto de um registro só para quem pode ver o registro. */
export async function GET(_req: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const key = (await params).key.join("/");
  if (/^representantes\/[a-f0-9]{32}\.webp$/.test(key)) return officialPhoto(key);
  if (/^resgate\/[a-f0-9]{32}\.webp$/.test(key)) return rescuePhoto(key);
  if (!/^reports\/[a-f0-9]{32}\.webp$/.test(key))
    return new Response("Não encontrado", { status: 404 });
  // Foto da galeria (report_media) ou foto de capa antiga (citizen_reports.photoKey).
  const media = await prisma.reportMedia.findUnique({
    where: { key },
    select: { hidden: true, report: { select: { status: true, userId: true } } },
  });
  const r =
    media?.report ??
    (await prisma.citizenReport.findFirst({
      where: { photoKey: key },
      select: { status: true, userId: true },
    }));
  if (!r) return new Response("Não encontrado", { status: 404 });
  // Foto ocultada pela moderação deixa de ser pública mesmo com a ocorrência publicada.
  const isPublic =
    !media?.hidden && (PUBLIC_REPORT_STATUSES as readonly string[]).includes(r.status);
  if (!isPublic) {
    const viewer = await getViewer();
    if (
      !viewer ||
      (viewer.user.id !== r.userId && !hasPermission(viewer.roles, "moderation.review")) ||
      (media?.hidden && !hasPermission(viewer.roles, "moderation.review"))
    )
      return new Response("Não encontrado", { status: 404 });
  }
  const body = await storage().get(key);
  if (!body) return new Response("Não encontrado", { status: 404 });
  return new Response(new Uint8Array(body), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": isPublic ? "public, max-age=3600" : "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": "inline",
    },
  });
}

/**
 * Foto oficial de representante (pnpm tse:fotos). É dado público de fonte oficial; só é servida
 * enquanto algum perfil aponta para ela.
 */
async function officialPhoto(key: string) {
  const used = await prisma.representative.findFirst({
    where: { photoUrl: `/api/fotos/${key}` },
    select: { id: true },
  });
  const body = used ? await storage().get(key) : null;
  if (!body) return new Response("Não encontrado", { status: 404 });
  return new Response(new Uint8Array(body), {
    headers: {
      "Content-Type": "image/webp",
      // O nome do arquivo é o hash do conteúdo: pode ficar em cache por muito tempo.
      "Cache-Control": "public, max-age=604800, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": "inline",
    },
  });
}

/**
 * Foto do mural do resgate voluntário: pública só depois de aprovada e com autorização específica;
 * antes disso, só a moderação vê.
 */
async function rescuePhoto(key: string) {
  const m = await prisma.rescueMessage.findUnique({
    where: { photoKey: key },
    select: { moderation: true, photoConsent: true },
  });
  if (!m || !m.photoConsent) return new Response("Não encontrado", { status: 404 });
  const isPublic = m.moderation === "APPROVED";
  if (!isPublic) {
    const viewer = await getViewer();
    if (!viewer || !hasPermission(viewer.roles, "moderation.review"))
      return new Response("Não encontrado", { status: 404 });
  }
  const body = await storage().get(key);
  if (!body) return new Response("Não encontrado", { status: 404 });
  return new Response(new Uint8Array(body), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": isPublic ? "public, max-age=3600" : "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": "inline",
    },
  });
}
