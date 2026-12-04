import Link from "next/link";
import { prisma } from "@g360/database";
import {
  SUMMARY_KINDS,
  summaryCandidates,
  summarySource,
  type SummaryKind,
  type SummarySource,
} from "@g360/database/plain-summary";
import { IMPACT_MAX_POINTS, IMPACT_NO_BASIS, SUMMARY_MAX_CHARS } from "@g360/ai";
import { Badge, Button, Label } from "@g360/ui";
import { formatDateTime, hasPermission } from "@g360/shared";
import { requirePermission } from "@/lib/authz";
import { getMunicipality } from "@/lib/data";
import { summaryAiConfig, summaryProviderLabel, SUMMARY_DAILY_LIMIT } from "@/lib/summaries";
import {
  generateSummaries,
  publishReadySummaries,
  reviewSummary,
  unpublishSummary,
} from "@/app/admin/resumos-actions";

export const metadata = { title: "Resumos em linguagem simples" };

const HIDE_DEMO = process.env.NODE_ENV === "production";
const lastDay = () => new Date(Date.now() - 86_400_000);
const area =
  "w-full rounded-xl border border-border bg-surface p-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

async function withSource<T extends { kind: string; entityId: string }>(rows: T[]) {
  return Promise.all(
    rows.map(async (r) => ({
      row: r,
      src: (r.kind in SUMMARY_KINDS
        ? await summarySource(prisma, r.kind as SummaryKind, r.entityId, { hideDemo: HIDE_DEMO })
        : null) as SummarySource | null,
    })),
  );
}

export default async function SummariesAdmin() {
  const viewer = await requirePermission("content.edit", "/admin/resumos");
  const canPublish = hasPermission(viewer.roles, "content.publish");
  const m = await getMunicipality();
  if (!m) return <p>Município não cadastrado. Rode o seed do banco.</p>;
  const aiCfg = summaryAiConfig();
  const ai = aiCfg !== null;
  const openbotOn = (process.env.OPENBOT_INBOX_TOKEN ?? "").length >= 32;
  const [drafts, published, usedToday, ...candidates] = await Promise.all([
    prisma.plainSummary.findMany({
      where: { municipalityId: m.id, status: "AWAITING_REVIEW" },
      orderBy: { generatedAt: "asc" },
      take: 30,
    }),
    prisma.plainSummary.findMany({
      where: { municipalityId: m.id, status: "PUBLISHED" },
      orderBy: { publishedAt: "desc" },
      take: 20,
      include: { reviewedBy: { select: { name: true } } },
    }),
    prisma.aiQuery.count({
      where: { status: { startsWith: "summary" }, createdAt: { gte: lastDay() } },
    }),
    ...(Object.keys(SUMMARY_KINDS) as SummaryKind[]).map((k) =>
      summaryCandidates(prisma, m.id, k, { limit: 50, hideDemo: HIDE_DEMO }),
    ),
  ]);
  const draftItems = await withSource(drafts);
  const publishedItems = await withSource(published);
  const ready = draftItems.filter(
    ({ row, src }) => row.problems.length === 0 && src && src.hash === row.sourceHash,
  ).length;

  return (
    <div className="space-y-10">
      <section className="space-y-3" aria-labelledby="resumos">
        <h1 id="resumos" className="page-title">
          Resumos em linguagem simples
        </h1>
        <p className="text-sm text-muted-foreground">
          A IA escreve só o rascunho, a partir do texto oficial coletado. O verificador confere que
          todo valor e número do resumo está no texto oficial. Nada aparece no site antes de uma
          pessoa da equipe revisar e publicar, e o resumo sai do ar sozinho se o texto oficial
          mudar.
        </p>
        <p className="text-sm">
          {ai
            ? `Rascunhos nas últimas 24 horas: ${usedToday} de ${SUMMARY_DAILY_LIMIT}. Pelo botão, quem escreve: ${summaryProviderLabel(aiCfg)}.`
            : `Rascunhos nas últimas 24 horas: ${usedToday} de ${SUMMARY_DAILY_LIMIT}. O botão de gerar está desligado (sem OPENAI_API_KEY no servidor).`}
        </p>
        <p className="text-sm text-muted-foreground">
          {openbotOn
            ? "O OpenBot também busca a fila sozinho e envia rascunhos pela entrada dele (/api/openbot/resumos). Eles aparecem aqui marcados como “openbot”, conferidos pelo mesmo verificador."
            : "A entrada do OpenBot está desligada (OPENBOT_INBOX_TOKEN no servidor). Com ela ligada, o OpenBot escreve os rascunhos sem usar a chave da OpenAI."}
        </p>
      </section>

      <section className="space-y-4" aria-labelledby="revisao">
        <h2 id="revisao" className="section-title">
          Aguardando revisão ({draftItems.length})
        </h2>
        {draftItems.length === 0 && <p className="text-muted-foreground">Nenhum rascunho.</p>}
        {canPublish && ready > 0 && (
          <form
            action={publishReadySummaries}
            className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-muted p-4 text-sm"
          >
            <label className="flex items-center gap-2">
              <input type="checkbox" name="confirm" required className="size-4" />
              Li os rascunhos abaixo e estão corretos
            </label>
            <Button type="submit" size="sm">
              Publicar os {ready} prontos
            </Button>
            <span className="text-xs text-muted-foreground">
              Só vão os que passam no verificador e com o texto oficial atual.
            </span>
          </form>
        )}
        <ul className="space-y-4">
          {draftItems.map(({ row: s, src }) => {
            const title = src?.title ?? `${SUMMARY_KINDS[s.kind as SummaryKind] ?? s.kind}`;
            const outdated = !src || src.hash !== s.sourceHash;
            return (
              <li key={s.id} className="space-y-3 rounded-3xl border border-border bg-surface p-5">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <Badge tone="info">{SUMMARY_KINDS[s.kind as SummaryKind] ?? s.kind}</Badge>
                  <span>Rascunho de {formatDateTime(s.generatedAt)}</span>
                  {s.model && <span>· {s.model}</span>}
                  {outdated && (
                    <Badge tone="warning">
                      {src ? "Texto oficial mudou" : "Registro não está mais público"}
                    </Badge>
                  )}
                </div>
                <h3 className="font-semibold">
                  {src ? (
                    <Link href={src.url} className="underline-offset-2 hover:underline">
                      {title}
                    </Link>
                  ) : (
                    title
                  )}
                </h3>
                <details className="text-sm">
                  <summary className="cursor-pointer">Texto oficial usado</summary>
                  <pre className="mt-2 whitespace-pre-wrap rounded-lg bg-muted p-3 font-sans text-sm">
                    {s.sourceText}
                  </pre>
                </details>
                {s.problems.length > 0 && (
                  <ul className="space-y-1 text-sm text-danger" aria-label="Problemas encontrados">
                    {s.problems.map((p) => (
                      <li key={p}>{p}</li>
                    ))}
                  </ul>
                )}
                <form action={reviewSummary} className="space-y-2">
                  <input type="hidden" name="id" value={s.id} />
                  <Label htmlFor={`texto-${s.id}`}>
                    {s.kind === "billImpact"
                      ? `O que muda para você: um ponto por linha, até ${IMPACT_MAX_POINTS}`
                      : `Resumo (até ${SUMMARY_MAX_CHARS} caracteres)`}
                  </Label>
                  {s.kind === "billImpact" && (
                    <p className="text-xs text-muted-foreground">
                      Só o que o texto oficial permite afirmar, sem opinião. Se ele não basta,
                      publique a frase padrão: “{IMPACT_NO_BASIS}”
                    </p>
                  )}
                  <textarea
                    id={`texto-${s.id}`}
                    name="text"
                    rows={5}
                    maxLength={2000}
                    defaultValue={s.text}
                    className={area}
                  />
                  <div className="flex flex-wrap gap-2">
                    {canPublish && !outdated && (
                      <Button type="submit" size="sm" name="decision" value="publish">
                        Publicar<span className="sr-only"> resumo de {title}</span>
                      </Button>
                    )}
                    <Button type="submit" size="sm" variant="outline" name="decision" value="save">
                      Salvar e conferir<span className="sr-only"> resumo de {title}</span>
                    </Button>
                    <Button type="submit" size="sm" variant="ghost" name="decision" value="discard">
                      Descartar<span className="sr-only"> resumo de {title}</span>
                    </Button>
                  </div>
                </form>
                {outdated && src && ai && (
                  <form action={generateSummaries}>
                    <input type="hidden" name="kind" value={s.kind} />
                    <input type="hidden" name="entityId" value={s.entityId} />
                    <Button type="submit" size="sm" variant="outline">
                      Gerar rascunho novo<span className="sr-only"> de {title}</span>
                    </Button>
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {(ai || openbotOn) && (
        <section className="space-y-4" aria-labelledby="gerar">
          <h2 id="gerar" className="section-title">
            {ai ? "Gerar rascunhos" : "Fila sem resumo"}
          </h2>
          <p className="text-sm text-muted-foreground">
            {ai
              ? "Cada clique pede até 5 rascunhos, dos registros públicos mais recentes ainda sem resumo. "
              : "Fila que o OpenBot busca, dos registros públicos mais recentes ainda sem resumo. "}
            “O que muda para você” só vale para projetos de lei e emendas, que podem mudar regras;
            requerimentos, moções e indicações já têm a explicação fixa na página.
          </p>
          <ul className="row-list">
            {(Object.keys(SUMMARY_KINDS) as SummaryKind[]).map((k, i) => {
              const n = candidates[i]!.length;
              return (
                <li key={k} className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <span className="text-sm">
                    <span className="font-medium">{SUMMARY_KINDS[k]}</span> ·{" "}
                    {n === 0 ? "nenhum sem resumo" : `${n >= 50 ? "50 ou mais" : n} sem resumo`}
                  </span>
                  {ai && (
                    <form action={generateSummaries}>
                      <input type="hidden" name="kind" value={k} />
                      <Button type="submit" size="sm" variant="outline" disabled={n === 0}>
                        Gerar rascunhos<span className="sr-only"> de {SUMMARY_KINDS[k]}</span>
                      </Button>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="space-y-4" aria-labelledby="publicados">
        <h2 id="publicados" className="section-title">
          Publicados recentes
        </h2>
        {publishedItems.length === 0 && (
          <p className="text-muted-foreground">Nenhum resumo publicado.</p>
        )}
        <ul className="row-list">
          {publishedItems.map(({ row: s, src }) => (
            <li key={s.id} className="space-y-2 p-4">
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <Badge tone="success">{SUMMARY_KINDS[s.kind as SummaryKind] ?? s.kind}</Badge>
                {s.publishedAt && <span>Publicado em {formatDateTime(s.publishedAt)}</span>}
                {s.reviewedBy && <span>· por {s.reviewedBy.name}</span>}
                {(!src || src.hash !== s.sourceHash) && (
                  <Badge tone="warning">Fora do ar: texto oficial mudou</Badge>
                )}
              </div>
              <p className="font-medium">
                {src ? (
                  <Link href={src.url} className="underline-offset-2 hover:underline">
                    {src.title}
                  </Link>
                ) : (
                  "Registro não está mais público"
                )}
              </p>
              <p className="whitespace-pre-line text-sm">{s.text}</p>
              {canPublish && (
                <form action={unpublishSummary}>
                  <input type="hidden" name="id" value={s.id} />
                  <Button type="submit" size="sm" variant="ghost">
                    Retirar do site<span className="sr-only"> resumo de {src?.title ?? ""}</span>
                  </Button>
                </form>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
