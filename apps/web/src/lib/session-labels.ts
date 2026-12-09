import { formatDay, tallyVotes, type VoteChoice } from "@g360/shared";

/** "3 de dezembro de 2026" a partir de "2026-12-03" (dia civil, sem fuso). */
export function sessionDayLabel(day: string, withYear = true) {
  return formatDay(`${day}T00:00:00.000Z`, {
    day: "numeric",
    month: "long",
    ...(withYear ? { year: "numeric" } : {}),
  });
}

/** "Sessão ordinária", "Sessões ordinária e extraordinária". */
export function sessionKindsLabel(kinds: string[]) {
  const unique = [...new Set(kinds.map((k) => k.toLowerCase().trim()).filter(Boolean))];
  if (unique.length === 0) return "Sessão";
  if (unique.length === 1) return `Sessão ${unique[0]}`;
  return `Sessões ${unique.slice(0, -1).join(", ")} e ${unique.at(-1)}`;
}

/** Placar curto: "13 a 6" quando houve voto contrário; "20 a 0" quando foi unânime. */
export function scoreLabel(choices: VoteChoice[]) {
  const t = tallyVotes(choices);
  return `${t.counts.YES} a ${t.counts.NO}`;
}
