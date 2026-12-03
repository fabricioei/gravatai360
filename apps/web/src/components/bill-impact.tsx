import Link from "next/link";
import { prisma } from "@g360/database";
import { publishedSummary } from "@g360/database/plain-summary";
import { IMPACT_NO_BASIS, impactPoints } from "@g360/ai";
import { CircleCheck } from "lucide-react";
import {
  BILL_FAMILY,
  BILL_STAGE,
  billFamily,
  billNextStep,
  billStageEffect,
  formatDate,
  type BillStage,
} from "@g360/shared";

const DONE: BillStage[] = ["SANCTIONED", "PUBLISHED"];

export interface RelatedProject {
  id: string;
  kind: string;
  number: number;
  year: number;
  summary: string;
  stage: BillStage;
  /** true: citado na ementa desta matéria; false: é outra matéria que cita esta. */
  citedHere: boolean;
}

/**
 * "Entenda em 30 segundos": perguntas simples sobre a matéria.
 *
 * - O que é isto, em que pé está e qual o próximo passo: texto fixo pelo tipo e pela etapa (sem IA).
 * - O que está sendo votado e o que pode mudar: só aparecem se a equipe revisou e publicou o texto
 *   escrito com ajuda de IA a partir da ementa (com conferência de números). Se a ementa não basta,
 *   aparece a frase padrão dizendo isso, em vez de um efeito inventado.
 */
export async function BillImpact({
  project,
  related,
  className,
}: {
  project: { id: string; kind: string; summary: string; stage: BillStage; sourceUrl: string };
  related: RelatedProject[];
  className?: string;
}) {
  const family = billFamily(project.kind);
  const hideDemo = process.env.NODE_ENV === "production";
  const [impact, summary] = await Promise.all([
    publishedSummary(prisma, "billImpact", project.id, { hideDemo }).catch(() => null),
    publishedSummary(prisma, "bill", project.id, { hideDemo }).catch(() => null),
  ]);
  const info = family ? BILL_FAMILY[family] : null;
  const cited = related.filter((r) => r.citedHere);
  const stageEffect = billStageEffect(project.kind, project.stage);
  const nextStep = billNextStep(project.kind, project.stage);
  const reviewedAt = [impact?.reviewedAt, summary?.reviewedAt]
    .filter((d): d is Date => !!d)
    .sort((a, b) => b.getTime() - a.getTime())[0];

  const rows: { q: string; a: React.ReactNode }[] = [];
  if (info)
    rows.push({
      q: "O que é isto?",
      a: (
        <>
          {info.what}
          {!info.canChangeRules && cited.length > 0
            ? " O que pode mudar para você está no projeto citado abaixo."
            : ""}
        </>
      ),
    });
  if (summary) rows.push({ q: "O que está sendo votado?", a: summary.text });
  if (stageEffect)
    rows.push({
      q: "Já está valendo?",
      a: (
        <>
          <span className="sr-only">Situação: {BILL_STAGE[project.stage]}. </span>
          {stageEffect}
        </>
      ),
    });
  if (nextStep) rows.push({ q: "Qual é o próximo passo?", a: nextStep });
  if (rows.length === 0 && cited.length === 0) return null;
  const headingId = `entenda-${project.id}`;

  return (
    <section
      aria-labelledby={headingId}
      className={`rounded-3xl border border-border bg-surface ${className ?? ""}`}
    >
      <div className="p-5 pb-2 sm:p-6 sm:pb-2">
        <h2 id={headingId} className="section-title">
          Entenda em 30 segundos
        </h2>
      </div>
      <dl className="divide-y divide-border">
        {rows.map((r) => (
          <div
            key={r.q}
            className="grid gap-1.5 px-5 py-4 sm:grid-cols-[13rem_1fr] sm:gap-6 sm:px-6"
          >
            <dt className="font-semibold">{r.q}</dt>
            <dd className="text-pretty leading-relaxed">{r.a}</dd>
          </div>
        ))}
        {cited.length > 0 && (
          <div className="grid gap-1.5 px-5 py-4 sm:grid-cols-[13rem_1fr] sm:gap-6 sm:px-6">
            <dt className="font-semibold">
              {cited.length === 1 ? "Projeto citado" : "Projetos citados"}
            </dt>
            <dd>
              <ul className="space-y-3">
                {cited.map((r) => (
                  <li key={r.id}>
                    <Link
                      href={`/projetos-de-lei/${r.id}`}
                      className="font-medium text-accent-strong underline underline-offset-2"
                    >
                      {r.kind} {r.number}/{r.year}
                    </Link>
                    <span className="ml-2 text-xs text-muted-foreground">
                      {BILL_STAGE[r.stage]}
                    </span>
                    <p className="line-clamp-2 text-sm text-muted-foreground">{r.summary}</p>
                  </li>
                ))}
              </ul>
            </dd>
          </div>
        )}
      </dl>
      <p className="border-t border-border px-5 py-3 text-xs text-muted-foreground sm:px-6">
        {summary || impact ? (
          <>
            Respostas sobre o conteúdo escritas com ajuda de IA a partir da ementa oficial e
            revisadas pela equipe
            {reviewedAt ? ` em ${formatDate(reviewedAt, { dateStyle: "short" })}` : ""}. As demais
            vêm do tipo e da etapa registrados pela Câmara.
          </>
        ) : (
          "Respostas a partir do tipo e da etapa registrados pela Câmara."
        )}{" "}
        Não é opinião do portal. Em caso de dúvida, vale o{" "}
        <a
          href={project.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="underline underline-offset-2"
        >
          documento oficial
        </a>
        .
      </p>
    </section>
  );
}

/**
 * "O que muda no seu dia a dia": o destaque da página, em linguagem de conversa.
 *
 * Só mostra efeitos que a equipe revisou e publicou (texto escrito com ajuda de IA a partir da ementa,
 * com conferência de números). Sem esse texto, diz com franqueza que a explicação ainda está em
 * revisão, em vez de inventar um efeito. Matérias que não mudam regras (requerimento, moção…) ganham a
 * explicação fixa do tipo.
 */
export async function BillDailyImpact({
  project,
}: {
  project: { id: string; kind: string; stage: BillStage; sourceUrl: string };
}) {
  const family = billFamily(project.kind);
  const info = family ? BILL_FAMILY[family] : null;
  const hideDemo = process.env.NODE_ENV === "production";
  const impact = await publishedSummary(prisma, "billImpact", project.id, { hideDemo }).catch(
    () => null,
  );
  const noBasis = impact?.text.trim() === IMPACT_NO_BASIS;
  const points = impact && !noBasis ? impactPoints(impact.text) : [];
  const title =
    family === "amendment"
      ? "O que a emenda muda?"
      : DONE.includes(project.stage)
        ? "O que muda na prática?"
        : "O que pode mudar, se virar lei?";
  const rulesless = info !== null && !info.canChangeRules;

  return (
    <section
      id="o-que-muda"
      aria-labelledby="o-que-muda-titulo"
      className="relative isolate scroll-mt-24 overflow-hidden rounded-[1.75rem] bg-accent-soft p-6 sm:rounded-[2rem] sm:p-10"
    >
      <div className="mesh -z-10 opacity-40" aria-hidden="true" />
      <p className="pill bg-surface/80">Para o morador</p>
      <h2
        id="o-que-muda-titulo"
        data-reveal
        className="mt-4 text-balance text-[2rem] font-semibold leading-[1.02] tracking-[-0.045em] sm:text-[2.75rem]"
      >
        O que muda no seu dia a dia
      </h2>
      {points.length > 0 ? (
        <>
          <p className="mt-2 text-lg font-medium text-muted-foreground">{title}</p>
          <ul data-stagger className="mt-6 grid gap-3 sm:grid-cols-2">
            {points.map((pt) => (
              <li
                key={pt}
                className="flex gap-3 rounded-2xl bg-surface/90 p-5 text-[1.0625rem] leading-relaxed shadow-soft sm:text-lg"
              >
                <CircleCheck
                  className="mt-1 size-5 shrink-0 text-accent-strong"
                  aria-hidden="true"
                />
                <span>{pt}</span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="mt-4 max-w-[60ch] text-pretty text-lg leading-relaxed">
          {rulesless
            ? info!.what
            : noBasis
              ? IMPACT_NO_BASIS
              : "A explicação em linguagem simples deste projeto ainda está sendo revisada pela equipe. Ela aparece aqui assim que for conferida com o texto oficial."}
        </p>
      )}
      <p className="mt-6 text-xs text-muted-foreground">
        {points.length > 0 || noBasis
          ? `Escrito com ajuda de IA a partir da ementa oficial e revisado pela equipe${
              impact?.reviewedAt
                ? ` em ${formatDate(impact.reviewedAt, { dateStyle: "short" })}`
                : ""
            }. Não é opinião do portal.`
          : "Não é opinião do portal."}{" "}
        Em caso de dúvida, vale o{" "}
        <a
          href={project.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="underline underline-offset-2"
        >
          texto oficial
        </a>
        .
      </p>
    </section>
  );
}
