import { describe, expect, it } from "vitest";
import { lawValidity, parseLegislativeImport, sourceValidity } from "../src/legislative";

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const today = new Date("2026-06-15T15:00:00-03:00");

describe("lawValidity", () => {
  it("sem data de vigência não afirma que está em vigor", () => {
    expect(lawValidity({}, today)).toBe("UNKNOWN");
  });
  it("vigência no passado ou hoje = em vigor", () => {
    expect(lawValidity({ effectiveFrom: d("2026-06-15") }, today)).toBe("IN_FORCE");
    expect(lawValidity({ effectiveFrom: d("2020-01-01") }, today)).toBe("IN_FORCE");
  });
  it("vigência futura", () => {
    expect(lawValidity({ effectiveFrom: d("2026-06-16") }, today)).toBe("NOT_YET");
  });
  it("revogação prevalece, inclusive sem data de vigência", () => {
    expect(lawValidity({ effectiveFrom: d("2020-01-01"), revokedAt: d("2026-06-15") }, today)).toBe(
      "REVOKED",
    );
    expect(lawValidity({ revokedAt: d("2021-01-01") }, today)).toBe("REVOKED");
  });
  it("revogação futura ainda não conta", () => {
    expect(lawValidity({ effectiveFrom: d("2020-01-01"), revokedAt: d("2027-01-01") }, today)).toBe(
      "IN_FORCE",
    );
  });
  it("usa o dia de Brasília (23h de 15/06 ainda é 15/06)", () => {
    const late = new Date("2026-06-15T23:30:00-03:00");
    expect(lawValidity({ effectiveFrom: d("2026-06-16") }, late)).toBe("NOT_YET");
  });
});

describe("situação informada pelo portal oficial de legislação", () => {
  it("converte os textos publicados", () => {
    expect(sourceValidity("EM VIGOR")).toBe("IN_FORCE");
    expect(sourceValidity("REVOGADA")).toBe("REVOKED");
    expect(sourceValidity("REVOGADO")).toBe("REVOKED");
    expect(sourceValidity("VIGÊNCIA ESGOTADA")).toBe("EXPIRED");
    expect(sourceValidity("INCONSTITUCIONAL - ADIN Nº 70002612166")).toBe("UNCONSTITUTIONAL");
    expect(sourceValidity("SEM EFEITO")).toBe("NO_EFFECT");
  });
  it("texto desconhecido ou vazio não decide", () => {
    expect(sourceValidity("SUSPENSA")).toBeNull();
    expect(sourceValidity(null)).toBeNull();
    expect(lawValidity({ sourceStatus: "SUSPENSA" }, today)).toBe("UNKNOWN");
  });
  it("a situação da fonte prevalece sobre as datas", () => {
    expect(lawValidity({ sourceStatus: "REVOGADA", effectiveFrom: d("2020-01-01") }, today)).toBe(
      "REVOKED",
    );
    expect(lawValidity({ sourceStatus: "EM VIGOR" }, today)).toBe("IN_FORCE");
  });
});

describe("importação de leis e decretos", () => {
  const base = {
    format: "g360.legislativo/v1",
    source: { description: "Teste", url: "https://exemplo.gov.br", retrievedAt: "2026-01-01" },
  };
  const law = {
    kind: "Lei Ordinária",
    number: 1,
    year: 2026,
    summary: "Ementa",
    officialUrl: "https://exemplo.gov.br/lei/1",
  };
  it("aceita lei e decreto válidos", () => {
    const r = parseLegislativeImport({
      ...base,
      laws: [law],
      decrees: [
        { number: "10", year: 2026, summary: "Ementa", officialUrl: "https://exemplo.gov.br/d" },
      ],
    });
    expect(r.ok).toBe(true);
  });
  it("recusa duplicidade, revogação antes da vigência e link sem https", () => {
    const dup = parseLegislativeImport({ ...base, laws: [law, law] });
    expect(dup.ok).toBe(false);
    const rev = parseLegislativeImport({
      ...base,
      laws: [{ ...law, effectiveFrom: "2026-02-01", revokedAt: "2026-01-01" }],
    });
    expect(rev.ok ? [] : rev.issues.map((i) => i.message)).toContain(
      "Revogação antes da vigência.",
    );
    const http = parseLegislativeImport({
      ...base,
      laws: [{ ...law, officialUrl: "http://exemplo.gov.br/lei/1" }],
    });
    expect(http.ok).toBe(false);
  });
});
