import { describe, expect, it } from "vitest";
import {
  computeActivityRanking,
  informedJustification,
  isCouncilorProposal,
  type ActivityInput,
} from "../src/atividade";

const base = (): ActivityInput => ({
  people: [
    { id: "a", slug: "ana", termStart: "2025-01-01", termEnd: null },
    { id: "b", slug: "bia", termStart: "2025-01-01", termEnd: null },
    // Suplente que assumiu no meio do período: só conta a partir da posse.
    { id: "c", slug: "caio", termStart: "2026-11-15", termEnd: null },
    // Titular licenciado: em exercício no cadastro, mas a Câmara não o registra em nada.
    { id: "l", slug: "lic", termStart: "2025-01-01", termEnd: null },
    // Presidente: não vota nas nominais.
    { id: "p", slug: "pres", termStart: "2025-01-01", termEnd: null },
  ],
  sessions: [
    { id: "s1", date: "2026-11-05", hasAttendance: true },
    { id: "s2", date: "2026-11-20", hasAttendance: true },
  ],
  attendance: [
    { sessionId: "s1", representativeId: "a", present: true },
    { sessionId: "s2", representativeId: "a", present: true },
    { sessionId: "s1", representativeId: "b", present: false },
    { sessionId: "s2", representativeId: "b", present: true },
    { sessionId: "s2", representativeId: "c", present: true },
    { sessionId: "s1", representativeId: "p", present: true },
    { sessionId: "s2", representativeId: "p", present: true },
  ],
  ballots: [
    { key: "v1", date: "2026-11-05" },
    { key: "v2", date: "2026-11-20" },
  ],
  votes: [
    { ballotKey: "v1", representativeId: "a", choice: "YES" },
    { ballotKey: "v2", representativeId: "a", choice: "NO" },
    { ballotKey: "v2", representativeId: "b", choice: "ABSTENTION" },
    { ballotKey: "v2", representativeId: "c", choice: "YES" },
    { ballotKey: "v1", representativeId: "p", choice: "UNAVAILABLE" },
    { ballotKey: "v2", representativeId: "p", choice: "UNAVAILABLE" },
  ],
  authored: [
    { representativeId: "a", kind: "Requerimento", year: 2026, date: null },
    { representativeId: "a", kind: "Projeto de Lei", year: 2026, date: "2026-11-05" },
    { representativeId: "c", kind: "Moção", year: 2026, date: "2026-11-20" },
    // Antes da posse do suplente: não conta.
    { representativeId: "c", kind: "Requerimento", year: 2026, date: "2026-11-06" },
    // Fora do período importado: não conta.
    { representativeId: "a", kind: "Requerimento", year: 2025, date: "2025-03-01" },
    { representativeId: "b", kind: "Ata", year: 2026, date: null },
  ],
  exemptions: [
    {
      slug: "pres",
      name: "Pres",
      role: "Presidente",
      from: "2026-01-01",
      to: "2026-12-31",
      sourceUrl: "https://example.org",
      sourceLabel: "x",
    },
  ],
});

describe("computeActivityRanking", () => {
  const r = computeActivityRanking(base());
  const by = (slug: string) => r.rows.find((x) => x.slug === slug)!;

  it("conta presença e votos só a partir da posse, em percentual", () => {
    expect(by("caio").presence).toEqual({ done: 1, total: 1, rate: 1 });
    expect(by("caio").voting).toMatchObject({ done: 1, total: 1, rate: 1 });
    expect(by("caio").sessionsInOffice).toBe(1);
    expect(by("caio").proposals.count).toBe(1);
  });

  it("abstenção conta como participação; falta à votação não", () => {
    expect(by("bia").voting).toMatchObject({ done: 1, total: 2, rate: 0.5 });
    expect(by("bia").presence.rate).toBe(0.5);
  });

  it("presidente: conduzir a votação conta como participação, sem punir nem favorecer", () => {
    expect(by("pres").voting).toMatchObject({ done: 2, total: 2, rate: 1 });
    expect(by("pres").voting.exemptNote).toMatch(/Presidente/);
  });

  it("proposições por sessão em exercício, relativas ao maior valor", () => {
    expect(by("ana").proposals).toMatchObject({ count: 2, perSession: 1, relative: 1 });
    expect(by("caio").proposals.relative).toBe(1);
    expect(by("bia").proposals.count).toBe(0); // ata não é proposição
  });

  it("ordena pelo índice e divide posição em empate", () => {
    expect(r.rows.map((x) => [x.slug, x.score, x.rank])).toEqual([
      ["ana", 100, 1],
      ["caio", 100, 1],
      ["pres", 67, 3],
      ["bia", 33, 4],
    ]);
    expect(r.period).toEqual({ from: "2026-11-05", to: "2026-11-20" });
    expect(r.totals).toEqual({ sessions: 2, sessionsWithAttendance: 2, ballots: 2, proposals: 3 });
  });

  it("quem não tem nenhum registro no período fica fora da ordem, listado à parte", () => {
    expect(r.rows.some((x) => x.slug === "lic")).toBe(false);
    expect(r.unlisted).toEqual([{ id: "l", slug: "lic" }]);
  });

  it("critério sem dado para ninguém sai do índice", () => {
    const input = base();
    input.sessions = input.sessions.map((s) => ({ ...s, hasAttendance: false }));
    const x = computeActivityRanking(input);
    expect(x.criteria.presence).toBe(false);
    expect(x.rows.find((y) => y.slug === "bia")!.score).toBe(25); // média de 50% (votos) e 0 (proposições)
  });
});

describe("faltas justificadas", () => {
  it("falta justificada sai da conta de presença e das votações daquela sessão", () => {
    const input = base();
    input.attendance = input.attendance.map((a) =>
      a.representativeId === "b" && a.sessionId === "s1" ? { ...a, justified: true } : a,
    );
    input.ballots = input.ballots.map((b) => ({ ...b, sessionId: b.key === "v1" ? "s1" : "s2" }));
    const bia = computeActivityRanking(input).rows.find((x) => x.slug === "bia")!;
    expect(bia.presence).toEqual({ done: 1, total: 1, rate: 1 });
    expect(bia.voting).toMatchObject({ done: 1, total: 1, rate: 1 });
    expect(bia.justifiedAbsences).toBe(1);
  });

  it("justificativa informada vale só para a pessoa e os dias listados, e diz que é informada", () => {
    const list = [{ slug: "x", days: ["2026-12-01"], reason: "saúde", informedAt: "2026-12-04" }];
    expect(informedJustification("x", "2026-12-01", list)).toMatch(
      /^Justificativa informada: saúde/,
    );
    expect(informedJustification("x", new Date("2026-12-01T15:00:00Z"), list)).not.toBeNull();
    expect(informedJustification("x", "2026-12-03", list)).toBeNull();
    expect(informedJustification("y", "2026-12-01", list)).toBeNull();
  });
});

describe("isCouncilorProposal", () => {
  it("separa proposição de vereador de documento de expediente ou do Executivo", () => {
    expect(isCouncilorProposal("Requerimento")).toBe(true);
    expect(isCouncilorProposal("Emenda Modificativa (Projeto de Lei do Executivo 6/2026)")).toBe(
      true,
    );
    expect(isCouncilorProposal("Projeto de Lei do Executivo")).toBe(false);
    expect(isCouncilorProposal("Pedido de Urgência do Executivo")).toBe(false);
    expect(isCouncilorProposal("Correspondências")).toBe(false);
    expect(isCouncilorProposal("Redação Final (Projeto de Lei 3/2026)")).toBe(false);
  });
});
