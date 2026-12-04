import { prisma } from "@g360/database";
import { RESCUE_FORMATS } from "@g360/shared";
import { requirePermission } from "@/lib/authz";
import { listFrames } from "@/lib/resgate";
import { RescueAdminHeader } from "../ui";

export const metadata = { title: "Apoiadores · Resgate Voluntário" };
export const dynamic = "force-dynamic";

const nf = new Intl.NumberFormat("pt-BR");
const daysAgo = (d: number) => new Date(Date.now() - d * 86_400_000);

export default async function Supporters() {
  await requirePermission("moderation.review", "/admin/resgate/apoiadores");
  const weekAgo = daysAgo(7);
  const [total, week, byFrame, byFormat, frames] = await Promise.all([
    prisma.rescueSupporterDevice.count(),
    prisma.rescueSupporterDevice.count({ where: { createdAt: { gte: weekAgo } } }),
    prisma.rescueSupporterDevice.groupBy({ by: ["frameSlug"], _count: { _all: true } }),
    prisma.rescueSupporterDevice.groupBy({ by: ["format"], _count: { _all: true } }),
    listFrames(),
  ]);
  const frameName = (s: string | null) =>
    frames.find((f) => f.slug === s)?.phrase ?? s ?? "Não informado";
  const formatName = (s: string | null) =>
    s && s in RESCUE_FORMATS
      ? RESCUE_FORMATS[s as keyof typeof RESCUE_FORMATS].label
      : (s ?? "Não informado");
  return (
    <div className="space-y-10">
      <RescueAdminHeader
        current="/admin/resgate/apoiadores"
        description="Apoiadores únicos que baixaram ou compartilharam a moldura. Contamos um por aparelho (identificador anônimo, com hash), sem nome, foto ou contato: a foto nunca sai do aparelho da pessoa."
      />
      <dl className="fact-row">
        <div>
          <dt className="text-sm text-muted-foreground">Apoiadores únicos</dt>
          <dd className="figure mt-1 text-3xl">{nf.format(total)}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">Nos últimos 7 dias</dt>
          <dd className="figure mt-1 text-3xl">{nf.format(week)}</dd>
        </div>
      </dl>
      <div className="grid grid-cols-1 gap-10 md:grid-cols-2">
        {[
          ["Por moldura", byFrame.map((r) => [frameName(r.frameSlug), r._count._all] as const)],
          ["Por formato", byFormat.map((r) => [formatName(r.format), r._count._all] as const)],
        ].map(([title, rows]) => (
          <section key={title as string} className="space-y-3">
            <h2 className="section-title">{title as string}</h2>
            <table className="data-plain w-full text-sm">
              <tbody>
                {(rows as (readonly [string, number])[])
                  .sort((a, b) => b[1] - a[1])
                  .map(([k, v]) => (
                    <tr key={k}>
                      <td>{k}</td>
                      <td className="text-right tabular-nums">{nf.format(v)}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </section>
        ))}
      </div>
    </div>
  );
}
