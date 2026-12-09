import { describe, expect, it } from "vitest";
import {
  ibgeAgregadosCollector,
  ibgeSeriesUrl,
  IbgeFormatError,
  IBGE_SERIES,
  parseIbgeSeries,
  parseIbgeValue,
} from "../src";

// Formato conferido na API em 09/12/2026; valores fictícios.
const IBGE = "4309209";

const body = (variavel: number, serie: Record<string, string>, id = IBGE) => [
  {
    id: String(variavel),
    variavel: "Nome da variável",
    unidade: "Unidade",
    resultados: [
      {
        classificacoes: [],
        series: [{ localidade: { id, nivel: { id: "N6" }, nome: "Cidade (RS)" }, serie }],
      },
    ],
  },
];

describe("IBGE agregados", () => {
  it("monta a URL da consulta", () => {
    expect(ibgeSeriesUrl({ tabela: 6579, variavel: 9324 }, IBGE)).toBe(
      "https://servicodados.ibge.gov.br/api/v3/agregados/6579/periodos/all/variaveis/9324?localidades=N6[4309209]",
    );
  });

  it("ignora símbolos de ausência", () => {
    expect(parseIbgeValue("123")).toBe(123);
    expect(parseIbgeValue("468.288")).toBe(468.288);
    for (const v of ["-", "..", "...", "X", "", null]) expect(parseIbgeValue(v)).toBeNull();
  });

  it("lê a série e aplica a escala (Mil Reais → reais)", () => {
    const pib = IBGE_SERIES.find((s) => s.key === "ibge.pib")!;
    const doc = parseIbgeSeries(body(37, { "2022": "100", "2023": "..." }), pib, IBGE);
    expect(doc.valores).toEqual({ "2022": 100000 });
    expect(doc.localidade).toBe("Cidade (RS)");
  });

  it("recusa resposta de outra cidade", () => {
    const spec = IBGE_SERIES[0]!;
    expect(() => parseIbgeSeries(body(9324, { "2024": "1" }, "1234567"), spec, IBGE)).toThrow(
      IbgeFormatError,
    );
  });

  it("coleta todas as séries com id estável", async () => {
    const calls: string[] = [];
    const fetch = async (u: string) => {
      calls.push(u);
      const v = Number(/variaveis\/(\d+)/.exec(u)![1]);
      return new Response(JSON.stringify(body(v, { "2022": "10" })), { status: 200 });
    };
    const r = await ibgeAgregadosCollector.run({ fetch, config: { ibgeCode: IBGE } });
    expect(calls).toHaveLength(IBGE_SERIES.length);
    expect(r.records.map((x) => x.externalId)).toContain("ibge:4309209:6579:9324");
    expect(r.warnings).toEqual([]);
  });

  it("segue com aviso quando uma série falha", async () => {
    const fetch = async (u: string) =>
      u.includes("/5938/")
        ? new Response("erro", { status: 500 })
        : new Response(
            JSON.stringify(body(Number(/variaveis\/(\d+)/.exec(u)![1]), { "2022": "1" })),
          );
    const r = await ibgeAgregadosCollector.run({ fetch, config: { ibgeCode: IBGE } });
    expect(r.records).toHaveLength(IBGE_SERIES.length - 1);
    expect(r.warnings?.[0]).toMatch(/PIB/);
  });

  it("exige ibgeCode", async () => {
    await expect(
      ibgeAgregadosCollector.run({ fetch: async () => new Response("[]"), config: {} }),
    ).rejects.toThrow(/ibgeCode/);
  });
});
