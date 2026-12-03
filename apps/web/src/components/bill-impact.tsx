import Link from "next/link";
import { prisma } from "@g360/database";
import { publishedSummary } from "@g360/database/plain-summary";
import { IMPACT_NO_BASIS, impactPoints } from "@g360/ai";
import {
  BILL_FAMILY,
  BILL_STAGE,
  billFamily,
  billStageEffect,
  formatDate,
  type BillStage,
} from "@g360/shared";
import { getReferencedProjects } from "@/lib/legislative";

const DONE: BillStage[] = ["SANCTIONED", "PUBLISHED"];

/**
 * "Como isto afeta você" na página de uma matéria da Câmara.
 *
 * 1. O que este tipo de matéria pode fazer (texto fixo, sem IA) e em que pé está.
 * 2. O que muda na prática: só aparece se a equipe revisou e publicou (rascunho da IA a partir da ementa,
 *    com conferência de números). Se a ementa não basta, aparece a frase padrão dizendo isso.
 * 3. Projetos citados na ementa, com link (ex.: requerimento que pede a votação de um projeto).
 */
export async function BillImpact({
  project,
  className,
}: {
  project: { id: string; kind: string; summary: string; stage: BillStage; sourceUrl: string };
  className?: string;
}) {
  const family = billFamily(project.kind);
  const [reviewed, related] = await Promise.all([
    publishedSummary(prisma, "billImpact", project.id, {
      hideDemo: process.env.NODE_ENV === "production",
    }).catch(() => null),
    getReferencedProjects(project).catch(() => []),
  ]);
  if (!family && !reviewed && related.length === 0) return null;
  const info = family ? BILL_FAMILY[family] : null;
  const stageEffect = billStageEffect(project.kind, project.stage);
  const noBasis = reviewed?.text.trim() === IMPACT_NO_BASIS;
  const points = reviewed && !noBasis ? impactPoints(reviewed.text) : [];
  const pointsTitle =
    family === "amendment"
      ? "O que a emenda muda"
      : DONE.includes(project.stage)
        ? "O que muda na prática"
        : "O que pode mudar, se virar lei";
  const headingId = `afeta-${project.id}`;

  return (
    <div className={className}>
      <section
        aria-labelledby={headingId}
        className="divide-y divide-border rounded-xl border border-border bg-surface"
      >
        <div className="space-y-3 p-5 sm:p-6">
          <h2 id={headingId} className="label-mono text-muted-foreground">
            Como isto afeta você
          </h2>
          {info && (
            <p className="text-pretty text-lg leading-relaxed">
              {info.what}
              {!info.canChangeRules && related.length > 0
                ? " O que pode mudar para você está no projeto citado abaixo."
                : ""}
            </p>
          )}
          {stageEffect && (
            <p className="flex gap-2.5 text-pretty leading-relaxed">
              <span
                className="mt-2.5 size-1.5 shrink-0 rounded-full bg-accent-strong"
                aria-hidden="true"
              />
              <span>
                <span className="sr-only">Situação: {BILL_STAGE[project.stage]}. </span>
                {stageEffect}
              </span>
            </p>
          )}
        </div>

        {reviewed && (
          <div className="space-y-3 p-5 sm:p-6">
            <h3 className="font-semibold">{pointsTitle}</h3>
            {noBasis ? (
              <p className="text-pretty leading-relaxed text-muted-foreground">{IMPACT_NO_BASIS}</p>
            ) : (
              <ul className="space-y-2">
                {points.map((p) => (
                  <li key={p} className="flex gap-2.5 text-pretty leading-relaxed">
                    <span className="text-muted-foreground" aria-hidden="true">
                      —
                    </span>
                    <span>{p}</span>
                  </li>
                ))}
              </ul>
            )}
            <p className="text-xs text-muted-foreground">
              Escrito com ajuda de IA a partir da ementa oficial e revisado pela equipe
              {reviewed.reviewedAt
                ? ` em ${formatDate(reviewed.reviewedAt, { dateStyle: "short" })}`
                : ""}
              . Não é opinião do portal. Em caso de dúvida, vale o{" "}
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
          </div>
        )}

        {related.length > 0 && (
          <div className="space-y-2 p-5 sm:p-6">
            <h3 className="text-sm text-muted-foreground">
              {related.length === 1 ? "Projeto citado" : "Projetos citados"}
            </h3>
            <ul className="space-y-3">
              {related.map((r) => (
                <li key={r.id}>
                  <Link
                    href={`/projetos-de-lei/${r.id}`}
                    className="font-medium text-accent-strong underline underline-offset-2"
                  >
                    {r.kind} {r.number}/{r.year}
                  </Link>
                  <span className="ml-2 text-xs text-muted-foreground">{BILL_STAGE[r.stage]}</span>
                  <p className="line-clamp-2 text-sm text-muted-foreground">{r.summary}</p>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
