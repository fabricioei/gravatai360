import Link from "next/link";
import { CircleHelp, ThumbsDown, ThumbsUp } from "lucide-react";
import { BILL_OPINION_OPTIONS, type BillOpinionOption } from "@g360/shared";
import { setBillOpinion } from "@/app/projetos-de-lei/actions";

const ICON = { FAVOR: ThumbsUp, AGAINST: ThumbsDown, NEED_INFO: CircleHelp } as const;
const BAR: Record<BillOpinionOption, string> = {
  FAVOR: "bg-accent-strong",
  AGAINST: "bg-foreground/70",
  NEED_INFO: "bg-foreground/25",
};

/**
 * "Qual é a sua opinião?": posição dos moradores, separada do placar oficial e com cores próprias,
 * para não ser confundida com a votação da Câmara. Funciona sem JavaScript (formulário).
 */
export function BillOpinion({
  projectId,
  opinions,
  signedIn,
}: {
  projectId: string;
  opinions: Record<BillOpinionOption, number> & { total: number; mine: BillOpinionOption | null };
  signedIn: boolean;
}) {
  const keys = Object.keys(BILL_OPINION_OPTIONS) as BillOpinionOption[];
  const pct = (k: BillOpinionOption) =>
    opinions.total ? Math.round((opinions[k] / opinions.total) * 100) : 0;
  const returnTo = `/projetos-de-lei/${projectId}#opiniao`;

  return (
    <section
      id="opiniao"
      aria-labelledby="opiniao-titulo"
      className="scroll-mt-20 space-y-6 border-t border-border pt-10"
    >
      <div className="space-y-2">
        <h2 id="opiniao-titulo" className="section-title">
          Qual é a sua opinião?
        </h2>
        <p className="max-w-[60ch] text-[0.9375rem] text-muted-foreground">
          Espaço dos moradores, separado da votação oficial da Câmara.{" "}
          <a
            href="#o-que-muda"
            className="font-medium text-accent-strong underline underline-offset-2"
          >
            Antes, veja o que muda no seu dia a dia
          </a>
          .
        </p>
      </div>

      {signedIn ? (
        <form action={setBillOpinion} className="grid gap-2.5 sm:grid-cols-3">
          <input type="hidden" name="projectId" value={projectId} />
          {keys.map((k) => {
            const Icon = ICON[k];
            const on = opinions.mine === k;
            return (
              <button
                key={k}
                type="submit"
                name="option"
                value={k}
                aria-pressed={on}
                className={`press flex min-h-14 items-center justify-center gap-2 rounded-full border px-5 text-[0.9375rem] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  on
                    ? "border-foreground bg-foreground text-background"
                    : "border-border bg-surface hover:bg-muted"
                }`}
              >
                <Icon className="size-4" aria-hidden="true" />
                {BILL_OPINION_OPTIONS[k]}
              </button>
            );
          })}
        </form>
      ) : (
        <p className="rounded-2xl bg-muted px-5 py-4 text-[0.9375rem] leading-relaxed">
          <Link
            href={`/entrar?retorno=${encodeURIComponent(returnTo)}`}
            className="font-medium underline underline-offset-4"
          >
            Entre na sua conta
          </Link>{" "}
          para dizer se é a favor, contra ou se precisa de mais informações. Cada conta conta uma
          vez.
        </p>
      )}
      {signedIn && opinions.mine && (
        <p className="text-xs text-muted-foreground" aria-live="polite">
          Sua posição: {BILL_OPINION_OPTIONS[opinions.mine]}. Toque de novo para retirar ou escolha
          outra para trocar.
        </p>
      )}

      <div className="space-y-3">
        <p className="text-sm font-medium">
          {opinions.total === 0
            ? "Ninguém opinou ainda."
            : `${opinions.total} ${opinions.total === 1 ? "pessoa opinou" : "pessoas opinaram"}`}
        </p>
        {opinions.total > 0 && (
          <ul className="space-y-2.5">
            {keys.map((k) => (
              <li key={k} className="space-y-1">
                <div className="flex justify-between text-sm">
                  <span>{BILL_OPINION_OPTIONS[k]}</span>
                  <span className="tabular-nums text-muted-foreground">
                    {opinions[k]} · {pct(k)}%
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                  <div className={`h-full ${BAR[k]}`} style={{ width: `${pct(k)}%` }} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <p className="max-w-[70ch] text-xs leading-relaxed text-muted-foreground">
        Não é pesquisa eleitoral nem amostra estatística da população: mostra só quem quis opinar
        aqui, com uma posição por conta. Nenhuma posição individual é mostrada.
      </p>
    </section>
  );
}
