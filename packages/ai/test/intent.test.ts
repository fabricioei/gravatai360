import { describe, expect, it } from "vitest";
import { askGraviOpenAI, parseIntent, reasoningParams, type GraviDeps } from "../src";

const NOW = new Date("2026-12-03T12:00:00Z");

describe("leitura da pergunta (sem IA)", () => {
  it("contratos da Câmara em 2022 (caso real de produção)", () => {
    expect(parseIntent("Quais contratos a Câmara assinou em 2022?", NOW)).toEqual({
      kinds: ["contract"],
      agency: "camara",
      years: [2022],
    });
  });

  it("sinônimos de órgão, intervalo de anos e expressões de tempo", () => {
    expect(parseIntent("licitações da prefeitura entre 2021 e 2023", NOW)).toEqual({
      kinds: ["procurement"],
      agency: "prefeitura",
      years: [2021, 2022, 2023],
    });
    expect(parseIntent("pregões da CM este ano", NOW)).toMatchObject({
      agency: "camara",
      years: [2026],
    });
    expect(parseIntent("contratos dos vereadores no ano passado", NOW)).toMatchObject({
      agency: "camara",
      years: [2025],
    });
    expect(parseIntent("contratos e licitações do município", NOW)).toMatchObject({
      kinds: ["contract", "procurement"],
      agency: "prefeitura",
    });
  });

  it("não confunde valores e números de processo com ano; pergunta ambígua fica sem órgão", () => {
    expect(parseIntent("contrato de R$ 2.022,00 processo 2021/345", NOW).years).toEqual([]);
    expect(parseIntent("o que a câmara e a prefeitura contrataram", NOW).agency).toBeNull();
    expect(parseIntent("quem é o vereador mais votado", NOW).kinds).toEqual([]);
  });
});

describe("esforço de raciocínio da OpenAI", () => {
  it("menor aceito por cada família; outros modelos não recebem o parâmetro", () => {
    expect(reasoningParams("gpt-5-mini")).toEqual({ reasoning_effort: "minimal" });
    expect(reasoningParams("gpt-5")).toEqual({ reasoning_effort: "minimal" });
    expect(reasoningParams("gpt-5.1-mini")).toEqual({ reasoning_effort: "low" });
    expect(reasoningParams("o4-mini")).toEqual({ reasoning_effort: "low" });
    expect(reasoningParams("gpt-5-mini", "low")).toEqual({ reasoning_effort: "low" });
    expect(reasoningParams("gpt-5-mini", "qualquer")).toEqual({ reasoning_effort: "minimal" });
    expect(reasoningParams("gpt-4.1-mini")).toEqual({});
  });
});

describe("Gravi com filtro por órgão e ano", () => {
  const contract = {
    url: "/contratos/c1",
    numero: "12/2022",
    orgao: "CM DE GRAVATAI",
    valor: "15000.00",
    assinado_em: "2022-05-10",
  };
  const calls: unknown[] = [];
  const deps: GraviDeps = {
    search: async () => [],
    procurement: async () => null,
    contract: async () => contract,
    filter: async (f) => {
      calls.push(f);
      return { total: 1, itens: [contract] };
    },
  };

  it("filtra antes de chamar a IA, manda o total e pede raciocínio mínimo", async () => {
    let sent: { reasoning_effort?: string; messages: { content: string }[] } | null = null;
    const fetchImpl = (async (_url: string, init: RequestInit) => {
      sent = JSON.parse(String(init.body));
      return Response.json({
        model: "gpt-5-mini",
        choices: [
          {
            message: {
              content: JSON.stringify({
                resposta: "A Câmara assinou 1 contrato em 2022: o 12/2022, de R$ 15.000,00.",
                fontes: ["/contratos/c1"],
                periodo_referencia: "2022",
                dados_insuficientes: false,
              }),
            },
          },
        ],
      });
    }) as unknown as typeof fetch;
    const r = await askGraviOpenAI(
      { apiKey: "k", fetchImpl },
      "Quais contratos a Câmara assinou em 2022?",
      deps,
    );
    expect(calls).toEqual([{ kind: "contract", agency: "camara", years: [2022] }]);
    expect(sent!.reasoning_effort).toBe("minimal");
    const payload = JSON.parse(sent!.messages[1]!.content) as { dados: Record<string, unknown>[] };
    expect(payload.dados[0]).toMatchObject({
      filtro_aplicado: "Contratos da Câmara assinados em 2022",
      total_encontrado: 1,
      mostrando: 1,
    });
    expect(r.status).toBe("answered");
    expect(r.sources).toEqual(["/contratos/c1"]);
  });
});
