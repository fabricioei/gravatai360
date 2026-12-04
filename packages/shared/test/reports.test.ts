import { describe, expect, it } from "vitest";
import {
  PUBLIC_REPORT_STATUSES,
  REPORT_STATUS,
  REPORT_STATUS_FILTER,
  distanceMeters,
  formatProtocol,
  isProtocol,
  reportCategoryConfigSchema,
  autoReportTitle,
  publicAgencySchema,
  reportSchema,
  roundCoord,
} from "../src/reports";

const base = {
  category: "buracos-nas-ruas",
  title: "Buraco na pista",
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
  it("exige categoria, título, descrição e ponto de referência", () => {
    const r = reportSchema.safeParse({
      category: "X Y",
      title: "ab",
      description: "curto",
      locationHint: "",
    });
    expect(r.success).toBe(false);
    expect(r.error!.issues.map((i) => i.path[0]).sort()).toEqual([
      "category",
      "description",
      "locationHint",
      "title",
    ]);
  });
  it("título é opcional; sem ele o servidor monta um com a categoria e o local", () => {
    const r = reportSchema.parse({ ...base, title: "" });
    expect(r.title).toBeUndefined();
    expect(reportSchema.safeParse({ ...base, description: "Poste apagado" }).success).toBe(true);
    expect(autoReportTitle("Iluminação pública", "Rua das Flores,  em frente à escola")).toBe(
      "Iluminação pública: Rua das Flores, em frente à escola",
    );
    expect(autoReportTitle("Buracos nas ruas", "x".repeat(120))).toHaveLength(90);
  });
  it("órgão responsável só com fonte oficial e data da conferência", () => {
    const ok = {
      name: "Secretaria Municipal de Teste",
      sourceUrl: "https://gravatai.atende.net/",
      checkedAt: "2026-12-04",
      active: true,
    };
    expect(publicAgencySchema.safeParse(ok).success).toBe(true);
    expect(publicAgencySchema.safeParse({ ...ok, sourceUrl: "" }).success).toBe(false);
    expect(publicAgencySchema.safeParse({ ...ok, sourceUrl: "javascript:alert(1)" }).success).toBe(
      false,
    );
  });
  it("anonimato público e bairro são opcionais", () => {
    const r = reportSchema.parse({ ...base, anonymous: "1", neighborhoodId: "" });
    expect(r.anonymous).toBe("1");
    expect(r.neighborhoodId).toBeUndefined();
  });
  it("gera e reconhece o protocolo público", () => {
    expect(formatProtocol(2026, 1)).toBe("G360-2026-000001");
    expect(formatProtocol(2027, 123456)).toBe("G360-2027-123456");
    expect(isProtocol("G360-2026-000001")).toBe(true);
    expect(isProtocol("G360-2026-1")).toBe(false);
    expect(isProtocol("cl0abc")).toBe(false);
  });
  it("nunca trata resposta como solução: só RESOLVED conta como resolvida", () => {
    expect(REPORT_STATUS_FILTER.resolvidas.statuses).toEqual(["RESOLVED"]);
    expect(REPORT_STATUS.RESOLVED).toBe("Solução confirmada");
    expect(PUBLIC_REPORT_STATUSES).not.toContain("UNDER_MODERATION");
    expect(PUBLIC_REPORT_STATUSES).not.toContain("REJECTED");
  });
  it("valida categoria administrável (ícone da lista e cor em hexadecimal)", () => {
    const ok = reportCategoryConfigSchema.safeParse({
      name: "Buracos nas ruas",
      slug: "buracos-nas-ruas",
      icon: "CircleDot",
      color: "#B45309",
      active: true,
      sortOrder: "10",
    });
    expect(ok.success).toBe(true);
    const bad = reportCategoryConfigSchema.safeParse({
      name: "X",
      slug: "Com Espaço",
      icon: "<script>",
      color: "red",
      active: true,
      sortOrder: 1,
    });
    expect(bad.success).toBe(false);
  });
  it("calcula distância aproximada", () => {
    const d = distanceMeters({ lat: -29.944, lng: -50.992 }, { lat: -29.945, lng: -50.992 });
    expect(d).toBeGreaterThan(105);
    expect(d).toBeLessThan(115);
  });
});
