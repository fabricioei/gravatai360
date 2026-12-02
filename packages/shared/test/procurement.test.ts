import { describe, expect, it } from "vitest";
import { contractFlags, procurementFlags } from "../src/procurement";

describe("indicadores de atenção", () => {
  it("contratação direta e homologado acima do estimado", () => {
    expect(procurementFlags({ modality: "DISPENSA" }).map((f) => f.key)).toEqual(["direct"]);
    expect(
      procurementFlags({ modality: "PREGAO", estimatedValue: 100, awardedValue: 101 }).map(
        (f) => f.key,
      ),
    ).toEqual(["above-estimate"]);
    expect(procurementFlags({ modality: "PREGAO", estimatedValue: 100, awardedValue: 90 })).toEqual(
      [],
    );
    expect(procurementFlags({ modality: "PREGAO", estimatedValue: 0, awardedValue: 90 })).toEqual(
      [],
    );
  });

  it("acréscimo acima de 25% e vigência encerrada", () => {
    const now = new Date("2026-12-02T12:00:00Z");
    expect(contractFlags({ initialValue: 100, globalValue: 125, now })).toEqual([]);
    expect(contractFlags({ initialValue: 100, globalValue: 126, now }).map((f) => f.key)).toEqual([
      "over-25",
    ]);
    expect(
      contractFlags({ endsAt: new Date("2026-12-01T00:00:00Z"), now }).map((f) => f.key),
    ).toEqual(["ended"]);
    expect(contractFlags({ endsAt: new Date("2026-12-31T00:00:00Z"), now })).toEqual([]);
  });
});
