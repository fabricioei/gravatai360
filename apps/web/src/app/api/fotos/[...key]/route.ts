import { prisma } from "@g360/database";
import { PUBLIC_REPORT_STATUSES, hasPermission } from "@g360/shared";
import { getViewer } from "@/lib/authz";
import { storage } from "@/lib/storage";

/** Serve a foto de um registro só para quem pode ver o registro. */
export async function GET(_req: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const key = (await params).key.join("/");
  if (!/^reports\/[a-f0-9]{32}\.webp$/.test(key))
    return new Response("Não encontrado", { status: 404 });
  const r = await prisma.citizenReport.findFirst({
    where: { photoKey: key },
    select: { status: true, userId: true },
  });
  if (!r) return new Response("Não encontrado", { status: 404 });
  const isPublic = (PUBLIC_REPORT_STATUSES as readonly string[]).includes(r.status);
  if (!isPublic) {
    const viewer = await getViewer();
    if (
      !viewer ||
      (viewer.user.id !== r.userId && !hasPermission(viewer.roles, "moderation.review"))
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
