/**
 * Ranking de atividade dos vereadores na Câmara Municipal.
 *
 * Mede só o que a Câmara registra nas páginas públicas de cada sessão e que o portal já importou:
 * presença nas sessões, participação nas votações nominais e proposições apresentadas.
 * Não mede qualidade, mérito nem posição política. Mesma régua para todos: cada vereador é
 * contado só a partir da posse (suplentes e quem assumiu no meio do mandato) e em percentual.
 */

/** Dia civil (AAAA-MM-DD) de uma data gravada como dia, para comparar mandato e sessão sem fuso. */
export const isoDay = (d: Date | string) =>
  typeof d === "string" ? d.slice(0, 10) : d.toISOString().slice(0, 10);

/**
 * Quem preside a Câmara conduz a sessão e, na prática registrada pela própria Câmara, aparece como
 * "Não votou" nas votações nominais. Nesses períodos, conduzir a votação (estar registrado nela, com
 * qualquer marcação que não seja "Ausente") conta como participação: nem pune, nem favorece.
 */
export interface VotingExemption {
  slug: string;
  name: string;
  role: string;
  from: string;
  to: string;
  sourceUrl: string;
  sourceLabel: string;
}

export const CAMARA_PRESIDENCY: VotingExemption[] = [
  {
    slug: "dila",
    name: "Dila (Dilamar Soares)",
    role: "Presidente da Câmara em 2026",
    from: "2026-01-01",
    to: "2026-12-31",
    sourceUrl:
      "https://blogdochicopereira.com/dilamar-soares-e-eleito-presidente-da-camara-de-gravatai-para-2026/",
    sourceLabel: "Notícia da eleição da Mesa para 2026 (18/12/2025)",
  },
];

/**
 * Justificativas de falta que a Câmara ainda não publicou na página da sessão, mas que chegaram ao portal
 * por outro meio. Aparecem sempre como "informada", sem afirmar mais do que se sabe; quando a Câmara
 * publicar "Ausência justificada" (ou documento oficial), a informação oficial passa a valer e a linha sai daqui.
 */
export interface InformedJustification {
  slug: string;
  /** Dias das sessões (AAAA-MM-DD) a que a justificativa se refere. */
  days: string[];
  reason: string;
  informedAt: string;
}

export const INFORMED_ABSENCE_JUSTIFICATIONS: InformedJustification[] = [
  {
    slug: "fabio-avila",
    days: ["2026-12-01", "2026-12-03"],
    reason: "saúde",
    informedAt: "2026-12-04",
  },
];

/**
 * Texto da justificativa informada para a falta de uma pessoa numa sessão, ou null.
 * Só vale para ausência: presença registrada pela Câmara nunca é alterada.
 */
export function informedJustification(
  slug: string,
  day: Date | string,
  list: InformedJustification[] = INFORMED_ABSENCE_JUSTIFICATIONS,
): string | null {
  const d = isoDay(day);
  const hit = list.find((j) => j.slug === slug && j.days.includes(d));
  return hit
    ? `Justificativa informada: ${hit.reason} (a página da sessão na Câmara registra "Ausente")`
    : null;
}

/**
 * Tipos de documento que não são proposição de vereador: atas, correspondências, redação final,
 * mensagens e pedidos do Executivo. Ficam fora da contagem mesmo quando a Câmara indica um autor.
 */
const NOT_A_PROPOSAL = /^(ata|correspond[eê]ncias?|reda[cç][aã]o final|mensagem)\b|executivo/i;

/** O tipo pode trazer a matéria de origem entre parênteses ("Emenda (Projeto de Lei do Executivo 6/2026)"). */
export function isCouncilorProposal(kind: string) {
  return !NOT_A_PROPOSAL.test(kind.split(" (")[0]!.trim());
}

/** Votos que contam como participação: a pessoa registrou posição (inclusive abstenção). */
const VOTED = new Set(["YES", "NO", "ABSTENTION"]);

export interface ActivityPerson {
  id: string;
  slug: string;
  termStart: Date | string;
  termEnd: Date | string | null;
}

export interface ActivityInput {
  people: ActivityPerson[];
  /** Sessões importadas. `hasAttendance` = a Câmara publicou lista de presença e ela foi importada. */
  sessions: { id: string; date: Date | string; hasAttendance: boolean }[];
  /** `justified` = ausência com justificativa (publicada pela Câmara ou informada). */
  attendance: {
    sessionId: string;
    representativeId: string;
    present: boolean;
    justified?: boolean;
  }[];
  /** Cada votação nominal distinta (projeto + sessão + turno), com a data e a sessão. */
  ballots: { key: string; date: Date | string; sessionId?: string | null }[];
  votes: { ballotKey: string; representativeId: string; choice: string }[];
  /** Proposições publicadas de autoria de cada vereador; `date` = protocolo ou primeira votação. */
  authored: { representativeId: string; kind: string; year: number; date: Date | string | null }[];
  exemptions?: VotingExemption[];
}

export interface Ratio {
  done: number;
  total: number;
  /** 0–1, ou null quando o critério não se aplica à pessoa no período. */
  rate: number | null;
}

export interface ActivityRow {
  id: string;
  slug: string;
  rank: number;
  /** Índice 0–100: média simples dos critérios que se aplicam à pessoa. */
  score: number;
  presence: Ratio;
  voting: Ratio & { exemptNote?: string };
  proposals: { count: number; perSession: number; relative: number | null };
  /** Faltas justificadas: não contam como ausência (a sessão sai da conta de presença e de votações). */
  justifiedAbsences: number;
  /** Sessões do período em que estava em exercício (base para proposições por sessão). */
  sessionsInOffice: number;
}

export interface ActivityRanking {
  rows: ActivityRow[];
  period: { from: string; to: string } | null;
  totals: {
    sessions: number;
    sessionsWithAttendance: number;
    ballots: number;
    proposals: number;
  };
  /**
   * Em exercício no cadastro, mas sem nenhum registro (presença ou voto) da Câmara no período: em geral,
   * titular licenciado cuja vaga é ocupada por suplente. Fica fora da ordem, listado à parte.
   */
  unlisted: { id: string; slug: string }[];
  /** Critérios que entraram no índice (um critério sem dado para ninguém fica de fora). */
  criteria: { presence: boolean; voting: boolean; proposals: boolean };
}

const ratio = (done: number, total: number): Ratio => ({
  done,
  total,
  rate: total > 0 ? done / total : null,
});

export function computeActivityRanking(input: ActivityInput): ActivityRanking {
  const days = input.sessions.map((s) => isoDay(s.date)).sort();
  const period = days.length ? { from: days[0]!, to: days[days.length - 1]! } : null;
  const inPeriod = (day: string) => !!period && day >= period.from && day <= period.to;
  const exemptions = input.exemptions ?? CAMARA_PRESIDENCY;

  const attendanceBy = new Map<string, Map<string, boolean>>();
  const justifiedBy = new Map<string, Set<string>>();
  for (const a of input.attendance) {
    const m = attendanceBy.get(a.representativeId) ?? new Map<string, boolean>();
    m.set(a.sessionId, a.present);
    attendanceBy.set(a.representativeId, m);
    if (!a.present && a.justified) {
      const j = justifiedBy.get(a.representativeId) ?? new Set<string>();
      j.add(a.sessionId);
      justifiedBy.set(a.representativeId, j);
    }
  }
  const votesBy = new Map<string, Map<string, string>>();
  for (const v of input.votes) {
    const m = votesBy.get(v.representativeId) ?? new Map<string, string>();
    m.set(v.ballotKey, v.choice);
    votesBy.set(v.representativeId, m);
  }

  let totalProposals = 0;
  const partial = input.people.map((p) => {
    const start = isoDay(p.termStart);
    const end = p.termEnd ? isoDay(p.termEnd) : "9999-12-31";
    const inOffice = (day: string) => day >= start && day <= end;

    const mySessions = input.sessions.filter((s) => inOffice(isoDay(s.date)));
    const att = attendanceBy.get(p.id);
    const justified = justifiedBy.get(p.id) ?? new Set<string>();
    const justifiedAbsences = mySessions.filter((s) => justified.has(s.id)).length;
    const withList = mySessions.filter((s) => s.hasAttendance && !justified.has(s.id));
    const present = withList.filter((s) => att?.get(s.id) === true).length;

    const exemption = exemptions.find((e) => e.slug === p.slug);
    const isExempt = (day: string) => !!exemption && day >= exemption.from && day <= exemption.to;
    const myVotes = votesBy.get(p.id);
    let records = mySessions.filter((s) => att?.has(s.id)).length;
    let ballots = 0;
    let voted = 0;
    let exemptCount = 0;
    for (const b of input.ballots) {
      const day = isoDay(b.date);
      if (!inOffice(day)) continue;
      const choice = myVotes?.get(b.key);
      if (choice) records++;
      if (isExempt(day)) {
        exemptCount++;
        ballots++;
        if (choice && choice !== "ABSENT") voted++;
        continue;
      }
      if (choice === "IMPEDED") continue; // impedimento legal (ex.: interesse próprio): fora da conta
      // Falta justificada: as votações daquela sessão não contam (a menos que tenha votado).
      if (b.sessionId && justified.has(b.sessionId) && !(choice && VOTED.has(choice))) continue;
      ballots++;
      if (choice && VOTED.has(choice)) voted++;
    }

    const count = input.authored.filter((a) => {
      if (a.representativeId !== p.id || !isCouncilorProposal(a.kind)) return false;
      if (a.date) {
        const day = isoDay(a.date);
        return inPeriod(day) && inOffice(day);
      }
      // Sem data informada pela Câmara: vale o ano do período e do mandato.
      return (
        !!period &&
        a.year >= Number(period.from.slice(0, 4)) &&
        a.year <= Number(period.to.slice(0, 4)) &&
        a.year >= Number(start.slice(0, 4))
      );
    }).length;
    totalProposals += count;

    return {
      id: p.id,
      slug: p.slug,
      records,
      justifiedAbsences,
      sessionsInOffice: mySessions.length,
      presence: ratio(present, withList.length),
      voting: {
        ...ratio(voted, ballots),
        ...(exemption && exemptCount > 0
          ? {
              exemptNote: `${exemption.role}: conduz as votações; estar na condução conta como participação.`,
            }
          : {}),
      },
      count,
    };
  });

  const perSession = (x: { count: number; sessionsInOffice: number }) =>
    x.sessionsInOffice > 0 ? x.count / x.sessionsInOffice : 0;
  const counted = partial.filter((r) => r.records > 0);
  const maxPerSession = Math.max(0, ...counted.map(perSession));
  const criteria = {
    presence: counted.some((r) => r.presence.rate !== null),
    voting: counted.some((r) => r.voting.rate !== null),
    proposals: maxPerSession > 0,
  };

  const listed = partial.filter((r) => r.sessionsInOffice > 0 && r.records > 0);
  const unlisted = partial
    .filter((r) => r.sessionsInOffice > 0 && r.records === 0)
    .map((r) => ({ id: r.id, slug: r.slug }));
  const rows = listed
    .map((r) => {
      const relative = criteria.proposals ? perSession(r) / maxPerSession : null;
      const parts = [
        criteria.presence ? r.presence.rate : null,
        criteria.voting ? r.voting.rate : null,
        relative,
      ].filter((x): x is number => x !== null);
      const score = parts.length
        ? Math.round((parts.reduce((s, x) => s + x, 0) / parts.length) * 100)
        : 0;
      return {
        id: r.id,
        slug: r.slug,
        rank: 0,
        score,
        presence: r.presence,
        voting: r.voting,
        proposals: { count: r.count, perSession: perSession(r), relative },
        justifiedAbsences: r.justifiedAbsences,
        sessionsInOffice: r.sessionsInOffice,
      } satisfies ActivityRow;
    })
    .sort(
      (a, b) =>
        b.score - a.score ||
        (b.proposals.relative ?? 0) - (a.proposals.relative ?? 0) ||
        (b.presence.rate ?? 0) - (a.presence.rate ?? 0) ||
        a.slug.localeCompare(b.slug),
    );
  // Posição de competição: empate no índice divide a posição (1, 2, 2, 4…).
  rows.forEach((r, i) => {
    r.rank = i > 0 && rows[i - 1]!.score === r.score ? rows[i - 1]!.rank : i + 1;
  });

  return {
    rows,
    period,
    unlisted,
    totals: {
      sessions: input.sessions.length,
      sessionsWithAttendance: input.sessions.filter((s) => s.hasAttendance).length,
      ballots: input.ballots.length,
      proposals: totalProposals,
    },
    criteria,
  };
}
