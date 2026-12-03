import { describe, expect, it } from "vitest";
import {
  PAY_REFERENCES,
  VEREADOR_SUBSIDIO_2026,
  payReference,
  payrollCost,
  timesOf,
} from "../src/payroll";
import type { RreoRowInput } from "../src/rreo";

// Valores reais do SICONFI, RGF 2025 3º quadrimestre, Anexo 01 da Câmara de Gravataí (co_poder=L), recortados.
const r = (cod: string, conta: string, coluna: string, valor: number): RreoRowInput => ({
  rotulo: "Padrão",
  coluna,
  cod_conta: cod,
  conta,
  valor,
});
const T = "TOTAL (ÚLTIMOS 12 MESES) (a)";
const camara: RreoRowInput[] = [
  r("DespesaComPessoalBruta", "DESPESA BRUTA COM PESSOAL (I)", "<MR>", 3905137.24),
  r("DespesaComPessoalBruta", "DESPESA BRUTA COM PESSOAL (I)", T, 21674144.17),
  r("DespesaComPessoalAtivoBruta", "Pessoal Ativo", T, 19525581.78),
  r("ObrigacoesPatronais", "Obrigações Patronais", T, 3553834.98),
  r("DespesaComPessoalInativoEPensionistasBruta", "Pessoal Inativo e Pensionistas", T, 2148562.39),
  r("DespesaComPessoalTotal", "DESPESA TOTAL COM PESSOAL - DTP (VI)", "Valor", 19525581.78),
  r(
    "DespesaComPessoalTotal",
    "DESPESA TOTAL COM PESSOAL - DTP (VI)",
    "% sobre a RCL Ajustada",
    1.6,
  ),
  r("LimiteMaximoDespesaComPessoalTotal", "LIMITE MÁXIMO (VII)", "Valor", 73053827.02),
  r("LimiteMaximoDespesaComPessoalTotal", "LIMITE MÁXIMO (VII)", "% sobre a RCL Ajustada", 6),
];

describe("payrollCost", () => {
  it("lê o total de 12 meses e as partes como publicados, e divide por 12 para a média", () => {
    const c = payrollCost({ exercicio: 2025, periodo: 3, periodicidade: "Q", rows: camara })!;
    expect(c.total12).toBe(21674144.17);
    expect(c.monthlyAverage).toBe(1806178.68);
    expect(c.ativo).toBe(19525581.78);
    expect(c.inativos).toBe(2148562.39);
    expect(c.encargos).toBe(3553834.98);
    expect(c.percentRcl).toBe(1.6);
    expect(c.limitPercent).toBe(6);
  });

  it("não inventa custo sem o total", () => {
    expect(payrollCost(null)).toBeNull();
    expect(
      payrollCost({ exercicio: 2025, periodo: 3, periodicidade: "Q", rows: camara.slice(0, 1) }),
    ).toBeNull();
  });
});

describe("valores por cargo", () => {
  it("vereador 2026 = subsídio da Lei 4.761/2024 + 4,18% (igual ao do secretário no Decreto 23.891/2026)", () => {
    expect(VEREADOR_SUBSIDIO_2026).toBe(15272.83);
    expect(payReference("secretario")!.min).toBe(VEREADOR_SUBSIDIO_2026);
  });

  it("toda referência tem fonte oficial com link e faixa coerente", () => {
    for (const p of PAY_REFERENCES) {
      expect(p.sources.length).toBeGreaterThan(0);
      for (const s of p.sources) expect(s.url).toMatch(/^https:\/\/gravatai\.cespro\.com\.br\//);
      expect(p.min).toBeLessThanOrEqual(p.max);
      if (p.steps) {
        expect(p.steps[0]!.value).toBe(p.min);
        expect(p.steps.at(-1)!.value).toBe(p.max);
      }
    }
  });

  it("compara em vezes com uma casa decimal", () => {
    expect(timesOf(28936.07, 2535.64)).toBe(11.4);
    expect(timesOf(1, 0)).toBeNull();
  });
});
