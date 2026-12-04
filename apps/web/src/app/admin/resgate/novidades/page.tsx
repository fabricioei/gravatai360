import { prisma } from "@g360/database";
import { Button } from "@g360/ui";
import { formatDateTime } from "@g360/shared";
import { requirePermission } from "@/lib/authz";
import { addRescueUpdate, reviewRescueUpdate } from "../../resgate-actions";
import { Field, RescueAdminHeader, area, field } from "../ui";

export const metadata = { title: "Novidades · Resgate Voluntário" };
export const dynamic = "force-dynamic";

const STATUS = {
  PENDING: "Aguardando revisão",
  APPROVED: "No site",
  REJECTED: "Recusada",
} as const;

export default async function Updates() {
  await requirePermission("content.publish", "/admin/resgate/novidades");
  const rows = await prisma.rescueUpdate.findMany({
    orderBy: [{ status: "asc" }, { detectedAt: "desc" }],
    take: 200,
  });
  return (
    <div className="space-y-8">
      <RescueAdminHeader
        current="/admin/resgate/novidades"
        description="Novidades de fontes oficiais (Câmara, Prefeitura, Diário Oficial, Justiça). O agente do OpenBot envia para /api/openbot/resgate e tudo fica aqui aguardando revisão; nada vai ao site sozinho. Confira a fonte antes de aprovar."
      />
      <ul className="divide-y divide-border border-y border-border">
        {rows.length === 0 && (
          <li className="py-5 text-muted-foreground">Nenhuma novidade ainda.</li>
        )}
        {rows.map((u) => (
          <li key={u.id} className="space-y-2 py-5">
            <p className="text-xs font-medium text-muted-foreground">
              {STATUS[u.status as keyof typeof STATUS]} · {formatDateTime(u.detectedAt)}
            </p>
            <p className="font-semibold">{u.title}</p>
            <p className="text-sm">{u.summary}</p>
            <p className="text-xs">
              <a href={u.sourceUrl} rel="noopener" className="underline">
                {u.sourceLabel}
              </a>
              {u.documentUrl && (
                <>
                  {" · "}
                  <a href={u.documentUrl} rel="noopener" className="underline">
                    documento
                  </a>
                </>
              )}
            </p>
            <form action={reviewRescueUpdate} className="flex gap-2">
              <input type="hidden" name="id" value={u.id} />
              {u.status !== "APPROVED" && (
                <Button
                  type="submit"
                  name="decision"
                  value="approve"
                  size="sm"
                  aria-label={`Publicar novidade: ${u.title.slice(0, 40)}`}
                >
                  Publicar
                </Button>
              )}
              {u.status !== "REJECTED" && (
                <Button type="submit" name="decision" value="reject" size="sm" variant="outline">
                  {u.status === "APPROVED" ? "Retirar do site" : "Recusar"}
                </Button>
              )}
            </form>
          </li>
        ))}
      </ul>
      <section className="space-y-4">
        <h2 className="section-title">Cadastrar novidade manualmente</h2>
        <form
          action={addRescueUpdate}
          className="grid grid-cols-1 gap-4 rounded-[1.5rem] bg-muted p-5 sm:grid-cols-2"
        >
          <div className="sm:col-span-2">
            <Field label="Título">
              <input name="title" required minLength={8} maxLength={200} className={field} />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Resumo fiel à fonte">
              <textarea
                name="summary"
                required
                minLength={20}
                maxLength={1000}
                rows={3}
                className={area}
              />
            </Field>
          </div>
          <Field label="Fonte (link https)">
            <input name="sourceUrl" type="url" required className={field} />
          </Field>
          <Field label="Nome da fonte">
            <input name="sourceLabel" required maxLength={120} className={field} />
          </Field>
          <Field label="Documento (link, opcional)">
            <input name="documentUrl" type="url" className={field} />
          </Field>
          <div className="sm:col-span-2">
            <Button type="submit">Publicar novidade</Button>
          </div>
        </form>
      </section>
    </div>
  );
}
