import { prisma } from "@g360/database";
import { Button } from "@g360/ui";
import { RESCUE_AUTHOR_KINDS, RESCUE_PILLARS, formatDateTime } from "@g360/shared";
import { requirePermission } from "@/lib/authz";
import { moderateSuggestion } from "../../resgate-actions";
import { RescueAdminHeader, field } from "../ui";

export const metadata = { title: "Sugestões · Resgate Voluntário" };
export const dynamic = "force-dynamic";

export default async function Suggestions({
  searchParams,
}: {
  searchParams: Promise<{ ver?: string }>;
}) {
  await requirePermission("moderation.review", "/admin/resgate/sugestoes");
  const ver = (await searchParams).ver === "aprovadas" ? "APPROVED" : "PENDING";
  const rows = await prisma.rescueSuggestion.findMany({
    where: { moderation: ver },
    orderBy: { createdAt: ver === "PENDING" ? "asc" : "desc" },
    take: 200,
  });
  const pillar = (s: string) => RESCUE_PILLARS.find((p) => p.slug === s)?.title ?? s;
  const kind = (s: string) => RESCUE_AUTHOR_KINDS.find((k) => k.value === s)?.label ?? s;
  return (
    <div className="space-y-8">
      <RescueAdminHeader
        current="/admin/resgate/sugestoes"
        description="Sugestões para 'Como podemos resolver?'. Aprovadas aparecem no site (nome só com autorização) e entram no relatório consolidado."
      />
      <nav className="flex gap-3 text-sm">
        <a href="?" className="underline">
          Pendentes
        </a>
        <a href="?ver=aprovadas" className="underline">
          Aprovadas
        </a>
      </nav>
      {rows.length === 0 && <p className="text-muted-foreground">Nada aqui.</p>}
      <ul className="divide-y divide-border border-y border-border">
        {rows.map((s) => (
          <li key={s.id} className="space-y-3 py-5">
            <p className="text-xs font-medium text-muted-foreground">
              {pillar(s.pillar)} · {kind(s.authorKind)} · {formatDateTime(s.createdAt)}
            </p>
            <p className="whitespace-pre-line">{s.text}</p>
            <p className="text-xs text-muted-foreground">
              {s.name ?? "Sem nome"}
              {s.organization && ` · ${s.organization}`}
              {s.publishName ? " · autorizou mostrar o nome" : " · não autorizou mostrar o nome"}
            </p>
            <form action={moderateSuggestion} className="flex flex-wrap items-center gap-2">
              <input type="hidden" name="id" value={s.id} />
              <label className="sr-only" htmlFor={`n-${s.id}`}>
                Nota interna
              </label>
              <input
                id={`n-${s.id}`}
                name="adminNote"
                placeholder="Nota interna (opcional)"
                maxLength={500}
                defaultValue={s.adminNote ?? ""}
                className={`${field} h-9 w-72`}
              />
              {ver === "PENDING" && (
                <Button
                  type="submit"
                  name="decision"
                  value="approve"
                  size="sm"
                  aria-label={`Aprovar sugestão: ${s.text.slice(0, 40)}`}
                >
                  Aprovar
                </Button>
              )}
              <Button type="submit" name="decision" value="reject" size="sm" variant="outline">
                {ver === "PENDING" ? "Recusar" : "Retirar do site"}
              </Button>
            </form>
          </li>
        ))}
      </ul>
    </div>
  );
}
