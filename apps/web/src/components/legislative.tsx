import Link from "next/link";
import { Bell, BellOff, ExternalLink, FileSearch } from "lucide-react";
import { Badge, Button, Card, CardContent } from "@g360/ui";
import { BILL_STAGE, VOTE_CHOICE, formatDay, type BillStage, type VoteChoice } from "@g360/shared";
import { toggleFollow } from "@/app/acompanhar/actions";

/** Iniciais como avatar quando não há foto oficial com origem registrada. */
export function RepresentativeAvatar({
  name,
  photoUrl,
  size = "md",
}: {
  name: string;
  photoUrl?: string | null;
  size?: "sm" | "md" | "lg" | "xl";
}) {
  const cls =
    size === "xl"
      ? "size-28 text-3xl sm:size-36 sm:text-4xl"
      : size === "lg"
        ? "size-24 text-2xl"
        : size === "sm"
          ? "size-9 text-xs"
          : "size-14 text-lg";
  if (photoUrl)
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={photoUrl}
        alt={`Foto oficial de ${name}`}
        className={`${cls} shrink-0 rounded-full border border-border object-cover`}
        loading="lazy"
      />
    );
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
  return (
    <span
      aria-hidden="true"
      className={`${cls} grid shrink-0 place-items-center rounded-full bg-muted font-semibold text-muted-foreground`}
    >
      {initials}
    </span>
  );
}

const VOTE_TONE: Record<VoteChoice, "success" | "danger" | "warning" | "neutral"> = {
  YES: "success",
  NO: "danger",
  ABSTENTION: "warning",
  ABSENT: "neutral",
  IMPEDED: "neutral",
  UNAVAILABLE: "neutral",
};
export function VoteBadge({ choice }: { choice: VoteChoice }) {
  return <Badge tone={VOTE_TONE[choice]}>{VOTE_CHOICE[choice]}</Badge>;
}

const STAGE_TONE: Partial<Record<BillStage, "success" | "danger" | "warning" | "info">> = {
  APPROVED: "success",
  SANCTIONED: "success",
  PUBLISHED: "success",
  REJECTED: "danger",
  VETOED: "danger",
  PARTIALLY_VETOED: "warning",
  READY_FOR_VOTE: "info",
};
export function StageBadge({ stage }: { stage: BillStage }) {
  return <Badge tone={STAGE_TONE[stage] ?? "neutral"}>{BILL_STAGE[stage]}</Badge>;
}

export function SourceLink({ href, label = "Fonte oficial" }: { href: string; label?: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 text-xs text-accent-strong underline underline-offset-2"
    >
      {label} <ExternalLink className="size-3" aria-hidden="true" />
    </a>
  );
}

/**
 * Rótulo da fonte de uma apresentação. Wikipédia não é fonte oficial: o rótulo diz isso em vez de
 * "Fonte oficial".
 */
export function bioSourceLabel(url: string) {
  try {
    const host = new URL(url).hostname;
    if (host === "wikipedia.org" || host.endsWith(".wikipedia.org"))
      return "Fonte: Wikipédia (não oficial)";
  } catch {
    // endereço inválido: cai no rótulo padrão
  }
  return "Fonte oficial";
}

export function projectTitle(p: { kind: string; number: number; year: number }) {
  return `${p.kind} ${p.number}/${p.year}`;
}

/**
 * Título para quem não lê juridiquês. "Pedido de Urgência do Executivo (PL do Executivo 97/2026)" nº 1/2026
 * vira "Urgência para o PL do Executivo 97/2026"; os demais tipos ficam como projectTitle.
 */
export function plainProjectTitle(p: { kind: string; number: number; year: number }) {
  const urgency = /^pedido de urg[êe]ncia\b[^(]*\(([^)]+)\)/i.exec(p.kind.trim());
  if (urgency) return `Urgência para o ${urgency[1]!.trim()}`;
  return projectTitle(p);
}

/** Frase do resultado: "A Câmara aprovou a urgência para o PL do Executivo 97/2026 por 13 a 6". */
export function voteSentence(
  p: { kind: string; number: number; year: number },
  result: string | null,
  yes: number,
  no: number,
) {
  const title = plainProjectTitle(p);
  const urgency = title.startsWith("Urgência para");
  const what = urgency ? `a ${title.charAt(0).toLowerCase()}${title.slice(1)}` : `o ${title}`;
  const score = no ? ` por ${yes} a ${no}` : yes ? ", sem votos contrários" : "";
  const r = (result ?? "").toLowerCase();
  if (/rejeit/.test(r)) return `A Câmara rejeitou ${what}${score}`;
  if (/aprov/.test(r)) return `A Câmara aprovou ${what}${score}`;
  return `${title}: ${r || "votado"}${score}`;
}

export function FollowButton({
  targetType,
  targetId,
  following,
  returnTo,
  label,
}: {
  targetType: "REPRESENTATIVE" | "BILL";
  targetId: string;
  following: boolean;
  returnTo: string;
  label: string;
}) {
  return (
    <form action={toggleFollow}>
      <input type="hidden" name="targetType" value={targetType} />
      <input type="hidden" name="targetId" value={targetId} />
      <input type="hidden" name="returnTo" value={returnTo} />
      <Button type="submit" variant={following ? "outline" : "primary"} aria-pressed={following}>
        {following ? <BellOff aria-hidden="true" /> : <Bell aria-hidden="true" />}
        {following ? `Deixar de acompanhar` : `Acompanhar`}
        <span className="sr-only"> {label}</span>
      </Button>
    </form>
  );
}

/** Estado vazio honesto: explica por que não há dados e como eles chegam. */
export function AwaitingData({ what, source }: { what: string; source: string }) {
  return (
    <Card className="rounded-none border-0 border-t border-border bg-transparent">
      <CardContent className="max-w-2xl space-y-3 px-0 pb-0 pt-8">
        <div className="flex items-center gap-2">
          <FileSearch className="size-5 text-muted-foreground" aria-hidden="true" />
          <h2 className="text-2xl font-semibold tracking-[-0.035em]">
            Ainda não há {what} publicados
          </h2>
        </div>
        <p className="text-muted-foreground">
          Só exibimos informações conferidas na fonte oficial ({source}) e revisadas pela equipe.
          Enquanto a revisão não termina, preferimos deixar esta página vazia a mostrar dados sem
          verificação.
        </p>
        <p className="text-sm">
          <Link href="/fontes" className="text-accent-strong underline">
            Ver a situação das fontes
          </Link>{" "}
          ·{" "}
          <Link href="/metodologia" className="text-accent-strong underline">
            Como verificamos
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}

export function TermLine({
  term,
}: {
  term: {
    startDate: Date;
    endDate: Date | null;
    note: string | null;
    party: { acronym: string } | null;
  };
}) {
  return (
    <span>
      {term.party ? `${term.party.acronym} · ` : ""}
      {formatDay(term.startDate, { year: "numeric" })}–
      {term.endDate ? formatDay(term.endDate, { year: "numeric" }) : "atual"}
      {term.note ? ` · ${term.note}` : ""}
    </span>
  );
}
