import { prisma } from "@g360/database";
import { Button } from "@g360/ui";
import { RESCUE_GROUPS, formatDateTime } from "@g360/shared";
import { requirePermission } from "@/lib/authz";
import { moderateRescueMessage, moderateSignatureMessage } from "../../resgate-actions";
import { RescueAdminHeader } from "../ui";

export const metadata = { title: "Depoimentos · Resgate Voluntário" };
export const dynamic = "force-dynamic";

function Decide({
  id,
  action,
  what,
}: {
  id: string;
  action: (fd: FormData) => Promise<void>;
  what: string;
}) {
  return (
    <div className="flex gap-2">
      <form action={action}>
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="decision" value="approve" />
        <Button type="submit" size="sm" aria-label={`Aprovar: ${what}`}>
          Aprovar
        </Button>
      </form>
      <form action={action}>
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="decision" value="reject" />
        <Button type="submit" size="sm" variant="outline" aria-label={`Recusar: ${what}`}>
          Recusar
        </Button>
      </form>
    </div>
  );
}

export default async function Testimonials({
  searchParams,
}: {
  searchParams: Promise<{ ver?: string }>;
}) {
  await requirePermission("moderation.review", "/admin/resgate/depoimentos");
  const ver = (await searchParams).ver === "aprovados" ? "APPROVED" : "PENDING";
  const [messages, sigMessages] = await Promise.all([
    prisma.rescueMessage.findMany({
      where: { moderation: ver },
      orderBy: { createdAt: ver === "PENDING" ? "asc" : "desc" },
      take: 100,
    }),
    prisma.rescueSignature.findMany({
      where: { confirmedAt: { not: null }, messageModeration: ver, message: { not: null } },
      orderBy: { confirmedAt: ver === "PENDING" ? "asc" : "desc" },
      take: 100,
      select: {
        id: true,
        name: true,
        neighborhood: true,
        publishName: true,
        message: true,
        confirmedAt: true,
      },
    }),
  ]);
  const group = (v: string | null) => RESCUE_GROUPS.find((g) => g.value === v)?.label ?? "";
  return (
    <div className="space-y-8">
      <RescueAdminHeader
        current="/admin/resgate/depoimentos"
        description="Recuse recados com ofensas, ataques pessoais, propaganda partidária, dados pessoais de terceiros ou fotos de outras pessoas sem autorização (ex.: vítimas, crianças). Recusar apaga a foto."
      />
      <nav className="flex gap-3 text-sm">
        <a
          href="?"
          aria-current={ver === "PENDING" ? "page" : undefined}
          className="underline aria-[current=page]:font-semibold aria-[current=page]:no-underline"
        >
          Pendentes
        </a>
        <a
          href="?ver=aprovados"
          aria-current={ver === "APPROVED" ? "page" : undefined}
          className="underline aria-[current=page]:font-semibold aria-[current=page]:no-underline"
        >
          Aprovados (para retirar)
        </a>
      </nav>
      <section className="space-y-3">
        <h2 className="section-title">Recados do mural ({messages.length})</h2>
        {messages.length === 0 && <p className="text-muted-foreground">Nada aqui.</p>}
        <ul className="divide-y divide-border border-y border-border">
          {messages.map((m) => (
            <li key={m.id} className="grid gap-4 py-4 sm:grid-cols-[8rem_minmax(0,1fr)_auto]">
              {m.photoKey ? (
                // eslint-disable-next-line @next/next/no-img-element -- foto pendente, servida só à moderação
                <img
                  src={`/api/fotos/${m.photoKey}`}
                  alt="Foto enviada ao mural"
                  className="size-32 rounded-xl object-cover"
                />
              ) : (
                <span className="hidden text-xs text-muted-foreground sm:block">Sem foto</span>
              )}
              <div className="min-w-0">
                <p className="whitespace-pre-line">
                  {m.message ?? <em className="text-muted-foreground">Sem texto</em>}
                </p>
                <p className="mt-2 text-xs text-muted-foreground">
                  {m.name ?? "Sem nome"} · {m.neighborhood ?? "sem bairro"} · {group(m.supportFor)}{" "}
                  · {formatDateTime(m.createdAt)}
                </p>
              </div>
              <Decide
                id={m.id}
                action={moderateRescueMessage}
                what={(m.message ?? "foto").slice(0, 40)}
              />
            </li>
          ))}
        </ul>
      </section>
      <section className="space-y-3">
        <h2 className="section-title">Mensagens do abaixo-assinado ({sigMessages.length})</h2>
        <ul className="divide-y divide-border border-y border-border">
          {sigMessages.map((s) => (
            <li key={s.id} className="grid gap-4 py-4 sm:grid-cols-[minmax(0,1fr)_auto]">
              <div>
                <p className="whitespace-pre-line">{s.message}</p>
                <p className="mt-2 text-xs text-muted-foreground">
                  {s.publishName ? s.name : "Nome não autorizado (aparece como Apoiador(a))"} ·{" "}
                  {s.neighborhood} · {formatDateTime(s.confirmedAt!)}
                </p>
              </div>
              <Decide
                id={s.id}
                action={moderateSignatureMessage}
                what={(s.message ?? "").slice(0, 40)}
              />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
