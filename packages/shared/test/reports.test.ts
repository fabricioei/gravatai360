import { describe, expect, it } from "vitest";
import { distanceMeters, reportSchema, roundCoord } from "../src/reports";

const base = {
  category: "POTHOLE",
  description: "Buraco grande no meio da pista, perigoso à noite.",
  locationHint: "Rua Fictícia, esquina",
};

describe("problemas urbanos", () => {
  it("arredonda a localização para cerca de 100 m", () => {
    expect(roundCoord(-29.944123)).toBe(-29.944);
    expect(roundCoord(-50.991987)).toBe(-50.992);
    const r = reportSchema.parse({ ...base, lat: "-29.944123", lng: "-50.991987" });
    expect(r).toMatchObject({ lat: -29.944, lng: -50.992 });
  });
  it("aceita sem localização, mas não com só uma coordenada", () => {
    expect(reportSchema.parse({ ...base, lat: "", lng: "" }).lat).toBeUndefined();
    expect(reportSchema.safeParse({ ...base, lat: "-29.9", lng: "" }).success).toBe(false);
  });
  it("recusa coordenadas claramente fora de Gravataí", () => {
    const r = reportSchema.safeParse({ ...base, lat: "-23.55", lng: "-46.63" });
    expect(r.success).toBe(false);
  });
  it("exige tipo, descrição e ponto de referência", () => {
    const r = reportSchema.safeParse({ category: "X", description: "curto", locationHint: "" });
    expect(r.success).toBe(false);
    expect(r.error!.issues.map((i) => i.path[0]).sort()).toEqual([
      "category",
      "description",
      "locationHint",
    ]);
  });
  it("calcula distância aproximada", () => {
    const d = distanceMeters({ lat: -29.944, lng: -50.992 }, { lat: -29.945, lng: -50.992 });
    expect(d).toBeGreaterThan(105);
    expect(d).toBeLessThan(115);
  });
});
