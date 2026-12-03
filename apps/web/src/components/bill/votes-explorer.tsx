"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { LayoutGrid, List, Search } from "lucide-react";
import { VOTE_CHOICE, VOTE_ORDER, type VoteChoice } from "@g360/shared";

export interface ExplorerVote {
  slug: string;
  name: string;
  photoUrl: string | null;
  party: string | null;
  choice: VoteChoice;
}

export interface ExplorerRound {
  key: string;
  label: string;
  votes: ExplorerVote[];
}

const TONE: Record<VoteChoice, string> = {
  YES: "bg-success/10 text-success ring-success/25",
  NO: "bg-danger/10 text-danger ring-danger/25",
  ABSTENTION: "bg-warning/10 text-warning ring-warning/30",
  ABSENT: "bg-muted text-foreground ring-foreground/25",
  IMPEDED: "bg-muted text-muted-foreground ring-border",
  UNAVAILABLE: "bg-muted text-muted-foreground ring-border",
};

const FILTERS: { key: "ALL" | VoteChoice | "OTHER"; label: string }[] = [
  { key: "ALL", label: "Todos" },
  { key: "YES", label: "Favoráveis" },
  { key: "NO", label: "Contrários" },
  { key: "ABSTENTION", label: "Abstenções" },
  { key: "ABSENT", label: "Ausentes" },
  { key: "UNAVAILABLE", label: "Sem informação" },
];

function Avatar({ name, photoUrl }: { name: string; photoUrl: string | null }) {
  if (photoUrl)
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={photoUrl}
        alt=""
        loading="lazy"
        decoding="async"
        width={48}
        height={48}
        className="size-12 shrink-0 rounded-full border border-border object-cover"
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
      className="grid size-12 shrink-0 place-items-center rounded-full bg-muted text-sm font-semibold text-muted-foreground"
    >
      {initials}
    </span>
  );
}

function Vote({ choice }: { choice: VoteChoice }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${TONE[choice]}`}
    >
      {choice === "UNAVAILABLE" ? "Sem informação" : VOTE_CHOICE[choice]}
    </span>
  );
}

/** Votos por vereador, com filtro por voto e partido, busca por nome e visão em cartões ou lista. */
export function VotesExplorer({ rounds }: { rounds: ExplorerRound[] }) {
  const [roundKey, setRoundKey] = useState(rounds[0]?.key ?? "");
  const [choice, setChoice] = useState<(typeof FILTERS)[number]["key"]>("ALL");
  const [party, setParty] = useState("");
  const [q, setQ] = useState("");
  const [view, setView] = useState<"cards" | "list">("cards");

  const round = rounds.find((r) => r.key === roundKey) ?? rounds[0];
  const votes = useMemo(() => round?.votes ?? [], [round]);
  const parties = useMemo(
    () => [...new Set(votes.map((v) => v.party).filter((p): p is string => !!p))].sort(),
    [votes],
  );
  const counts = useMemo(() => {
    const c: Record<string, number> = { ALL: votes.length };
    for (const k of VOTE_ORDER) c[k] = votes.filter((v) => v.choice === k).length;
    return c;
  }, [votes]);
  const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const list = votes.filter(
    (v) =>
      (choice === "ALL" || v.choice === choice) &&
      (!party || v.party === party) &&
      (!q.trim() || norm(v.name).includes(norm(q.trim()))),
  );
  if (!round) return null;

  const field =
    "h-11 rounded-lg border border-border bg-surface px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

  return (
    <div className="space-y-4">
      {rounds.length > 1 && (
        <label className="flex flex-col gap-1 text-sm sm:flex-row sm:items-center sm:gap-3">
          <span className="text-muted-foreground">Votação</span>
          <select
            className={field}
            value={round.key}
            onChange={(e) => {
              setRoundKey(e.target.value);
              setChoice("ALL");
              setParty("");
            }}
          >
            {rounds.map((r) => (
              <option key={r.key} value={r.key}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
      )}

      <div
        role="group"
        aria-label="Filtrar por voto"
        className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0"
      >
        {FILTERS.filter((f) => f.key === "ALL" || counts[f.key]! > 0).map((f) => (
          <button
            key={f.key}
            type="button"
            aria-pressed={choice === f.key}
            onClick={() => setChoice(f.key)}
            className={`press inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              choice === f.key
                ? "border-foreground bg-foreground text-background"
                : "border-border bg-surface hover:bg-muted"
            }`}
          >
            {f.label}
            <span className="tabular-nums opacity-70">{counts[f.key]}</span>
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <label className="relative flex-1">
          <span className="sr-only">Buscar vereador pelo nome</span>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar pelo nome"
            className={`${field} w-full pl-9`}
          />
        </label>
        <div className="flex gap-2">
          {parties.length > 1 && (
            <label className="flex-1 sm:flex-none">
              <span className="sr-only">Filtrar por partido</span>
              <select
                className={`${field} w-full`}
                value={party}
                onChange={(e) => setParty(e.target.value)}
              >
                <option value="">Todos os partidos</option>
                {parties.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div role="group" aria-label="Modo de visualização" className="flex shrink-0">
            {(
              [
                ["cards", "Cartões", LayoutGrid],
                ["list", "Lista", List],
              ] as const
            ).map(([k, label, Icon], i) => (
              <button
                key={k}
                type="button"
                aria-pressed={view === k}
                onClick={() => setView(k)}
                className={`grid size-11 place-items-center border border-border focus-visible:relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  i === 0 ? "rounded-l-lg" : "-ml-px rounded-r-lg"
                } ${view === k ? "bg-foreground text-background" : "bg-surface hover:bg-muted"}`}
              >
                <Icon className="size-4" aria-hidden="true" />
                <span className="sr-only">{label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <p className="text-sm text-muted-foreground" aria-live="polite">
        {list.length === votes.length
          ? `${votes.length} vereadores`
          : `${list.length} de ${votes.length} vereadores`}
      </p>

      {list.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          Nenhum vereador com esse filtro.
        </p>
      ) : view === "cards" ? (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((v) => (
            <li
              key={v.slug}
              className="flex items-center gap-3 rounded-3xl border border-border bg-surface p-3 transition-colors hover:border-foreground/20 sm:p-4"
            >
              <Avatar name={v.name} photoUrl={v.photoUrl} />
              <div className="min-w-0 flex-1">
                <Link
                  href={`/representantes/${v.slug}`}
                  className="block truncate font-medium hover:underline"
                >
                  {v.name}
                </Link>
                <p className="truncate text-xs text-muted-foreground">
                  {v.party ?? "Partido não informado"} ·{" "}
                  <Link
                    href={`/representantes/${v.slug}#votos`}
                    className="text-accent-strong underline underline-offset-2"
                  >
                    Histórico<span className="sr-only"> de votos de {v.name}</span>
                  </Link>
                </p>
              </div>
              <Vote choice={v.choice} />
            </li>
          ))}
        </ul>
      ) : (
        <ul className="divide-y divide-border rounded-3xl border border-border bg-surface">
          {list.map((v) => (
            <li key={v.slug} className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <Link href={`/representantes/${v.slug}`} className="font-medium hover:underline">
                  {v.name}
                </Link>
                <span className="ml-2 text-xs text-muted-foreground">{v.party ?? ""}</span>
              </div>
              <Vote choice={v.choice} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
