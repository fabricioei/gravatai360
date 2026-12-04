import Link from "next/link";
import { prisma } from "@g360/database";
import { Button } from "@g360/ui";
import { requirePermission } from "@/lib/authz";
import { DEFAULT_PROPOSAL, getSetting } from "@/lib/resgate";
import { saveProposalSettings } from "../../resgate-actions";
import { Field, RescueAdminHeader, area, field } from "../ui";

export const metadata = { title: "Projeto de Lei · Resgate Voluntário" };
export const dynamic = "force-dynamic";

export default async function Proposal() {
  await requirePermission("content.edit", "/admin/resgate/projeto-de-lei");
  const p = await getSetting("proposal", DEFAULT_PROPOSAL);
  // Candidatos no módulo legislativo (ementa com termos da proposta).
  const candidates = await prisma.legislativeProject.findMany({
    where: {
      OR: ["resgate", "socorr", "pré-hospitalar", "pre-hospitalar", "voluntári", "SCAPH"].map(
        (t) => ({
          summary: { contains: t, mode: "insensitive" as const },
        }),
      ),
    },
    orderBy: [{ year: "desc" }, { number: "desc" }],
    take: 15,
    select: { id: true, kind: true, number: true, year: true, summary: true, status: true },
  });
  return (
    <div className="space-y-8">
      <RescueAdminHeader
        current="/admin/resgate/projeto-de-lei"
        description="Dados do SCAPH-Voluntário. Enquanto não houver protocolo, deixe os campos vazios: o site mostra 'Aguardando protocolo'. Ao vincular o projeto do módulo legislativo, votos e tramitação oficiais passam a vir de lá."
      />
      <form action={saveProposalSettings} className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Projeto no módulo legislativo (id)"
          hint="Escolha na lista abaixo, quando o projeto já estiver importado."
        >
          <input
            name="projectId"
            defaultValue={p.projectId ?? ""}
            maxLength={64}
            className={field}
          />
        </Field>
        <Field label="Número do protocolo">
          <input
            name="protocolNumber"
            defaultValue={p.protocolNumber ?? ""}
            maxLength={60}
            className={field}
          />
        </Field>
        <Field label="Tramitação oficial (link da Câmara)">
          <input
            name="officialUrl"
            type="url"
            defaultValue={p.officialUrl ?? ""}
            className={field}
          />
        </Field>
        <Field label="Texto integral (link)">
          <input
            name="fullTextUrl"
            type="url"
            defaultValue={p.fullTextUrl ?? ""}
            className={field}
          />
        </Field>
        <Field label="Justificativa (link)">
          <input
            name="justificationUrl"
            type="url"
            defaultValue={p.justificationUrl ?? ""}
            className={field}
          />
        </Field>
        <span />
        <Field
          label="Situação atual em uma frase"
          hint="Aparece na primeira dobra. Vazio = etapa atual da linha do tempo."
        >
          <input
            name="statusText"
            defaultValue={p.statusText ?? ""}
            maxLength={160}
            className={field}
          />
        </Field>
        <Field label="Fonte da situação atual (link)">
          <input
            name="statusSourceUrl"
            type="url"
            defaultValue={p.statusSourceUrl ?? ""}
            className={field}
          />
        </Field>
        <div className="sm:col-span-2">
          <Field
            label="Qual o custo? (texto do site)"
            hint="Não afirme custo zero sem análise técnica e fiscal publicada."
          >
            <textarea
              name="costText"
              rows={4}
              required
              minLength={20}
              maxLength={1500}
              defaultValue={p.costText}
              className={area}
            />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Button type="submit">Salvar</Button>
        </div>
      </form>
      <section className="space-y-3">
        <h2 className="section-title">Projetos parecidos no módulo legislativo</h2>
        {candidates.length === 0 ? (
          <p className="text-muted-foreground">
            Nenhum projeto com esses termos foi importado ainda. Quando o PL for protocolado,
            importe-o pela{" "}
            <Link href="/admin/importacao" className="underline">
              importação manual
            </Link>{" "}
            e volte aqui.
          </p>
        ) : (
          <ul className="divide-y divide-border border-y border-border text-sm">
            {candidates.map((c) => (
              <li key={c.id} className="py-3">
                <p className="font-medium">
                  {c.kind} {c.number}/{c.year} · <code>{c.id}</code>
                </p>
                <p className="text-muted-foreground">{c.summary}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
