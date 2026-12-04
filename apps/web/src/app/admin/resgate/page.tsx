import Link from "next/link";
import { prisma } from "@g360/database";
import { publicCount } from "@g360/shared";
import { requirePermission } from "@/lib/authz";
import { mailMode } from "@/lib/mail";
import { campaignStats, signaturesByNeighborhood } from "@/lib/resgate";
import { RescueAdminHeader } from "./ui";

export const metadata = { title: "Resgate Voluntário" };
export const dynamic = "force-dynamic";

const nf = new Intl.NumberFormat("pt-BR");

export default async function RescueOverview() {
  await requirePermission("moderation.review", "/admin/resgate");
  const [
    stats,
    pending,
    pendingMessages,
    pendingSigMessages,
    byHood,
    pendingSuggestions,
    pendingUpdates,
  ] = await Promise.all([
    campaignStats(),
    prisma.rescueSignature.count({ where: { confirmedAt: null } }),
    prisma.rescueMessage.count({ where: { moderation: "PENDING" } }),
    prisma.rescueSignature.count({
      where: { confirmedAt: { not: null }, messageModeration: "PENDING", message: { not: null } },
    }),
    signaturesByNeighborhood(),
    prisma.rescueSuggestion.count({ where: { moderation: "PENDING" } }),
    prisma.rescueUpdate.count({ where: { status: "PENDING" } }),
  ]);
  const mail = mailMode();
  return (
    <div className="space-y-10">
      <RescueAdminHeader
        current="/admin/resgate"
        description="Campanha Gravataí pela Vida. Tudo o que aparece no site sai daqui; números são calculados do banco, e conteúdo factual só vai ao ar com fonte."
      />
      {mail !== "smtp" && (
        <p role="alert" className="rounded-2xl bg-warning/10 p-4 text-sm text-warning">
          {mail === "desligado"
            ? "O envio de e-mail está desligado neste servidor (SMTP_HOST vazio): o abaixo-assinado não aceita assinaturas até o SMTP ser configurado."
            : `E-mail em modo "${mail}" (desenvolvimento/testes): os links de confirmação não vão para a caixa de entrada.`}
        </p>
      )}
      <dl className="fact-row">
        {[
          ["Assinaturas confirmadas", stats.signatures],
          ["Aguardando confirmação", pending],
          ["Apoiadores com foto", stats.devices],
          ["Bairros participantes", stats.neighborhoods],
        ].map(([l, v]) => (
          <div key={l as string}>
            <dt className="text-sm text-muted-foreground">{l}</dt>
            <dd className="figure mt-1 text-3xl">{nf.format(v as number)}</dd>
          </div>
        ))}
      </dl>
      <section className="space-y-3">
        <h2 className="section-title">Pendências</h2>
        <ul className="divide-y divide-border border-y border-border">
          <li className="flex items-center justify-between py-3">
            <span>Recados do mural para moderar</span>
            <Link href="/admin/resgate/depoimentos" className="font-medium underline">
              {pendingMessages}
            </Link>
          </li>
          <li className="flex items-center justify-between py-3">
            <span>Mensagens do abaixo-assinado para moderar</span>
            <Link href="/admin/resgate/depoimentos" className="font-medium underline">
              {pendingSigMessages}
            </Link>
          </li>
          <li className="flex items-center justify-between py-3">
            <span>Sugestões de solução para moderar</span>
            <Link href="/admin/resgate/sugestoes" className="font-medium underline">
              {pendingSuggestions}
            </Link>
          </li>
          <li className="flex items-center justify-between py-3">
            <span>Novidades de fontes oficiais para revisar</span>
            <Link href="/admin/resgate/novidades" className="font-medium underline">
              {pendingUpdates}
            </Link>
          </li>
          <li className="flex items-center justify-between py-3">
            <span>Etapas da linha do tempo concluídas</span>
            <Link href="/admin/resgate/linha-do-tempo" className="font-medium underline">
              {stats.stepsDone} de {stats.steps}
            </Link>
          </li>
        </ul>
      </section>
      <section className="space-y-3">
        <h2 className="section-title">Assinaturas por bairro</h2>
        <p className="text-sm text-muted-foreground">
          No site, bairros com menos de 3 assinaturas aparecem como &quot;menos de 3&quot;. Aqui o
          número é exato.
        </p>
        {byHood.length === 0 ? (
          <p className="text-muted-foreground">Nenhuma assinatura confirmada ainda.</p>
        ) : (
          <div className="data-plain">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-muted-foreground">
                  <th className="py-2 pr-4 font-medium">Bairro</th>
                  <th className="py-2 pr-4 text-right font-medium">Assinaturas</th>
                  <th className="py-2 text-right font-medium">No site</th>
                </tr>
              </thead>
              <tbody>
                {byHood.map((b) => (
                  <tr key={b.key} className="border-t border-border">
                    <td className="py-2 pr-4">{b.name}</td>
                    <td className="py-2 pr-4 text-right tabular-nums">{b.count}</td>
                    <td className="py-2 text-right tabular-nums">
                      {publicCount(b.count) ?? "menos de 3"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
