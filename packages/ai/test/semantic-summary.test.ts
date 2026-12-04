import { describe, expect, it } from "vitest";
import {
  BILL_IMPACT_PROMPT,
  IMPACT_NO_BASIS,
  impactPoints,
  verifyImpact,
  EMBEDDING_DIMENSIONS,
  OpenAIHttpError,
  draftPlainSummaryOpenAI,
  draftPlainSummaryWebhook,
  summaryWebhookPayload,
  SUMMARY_WEBHOOK_FORMAT,
  openAIEmbedder,
  verifySummary,
} from "../src";

function fakeFetch(handler: (url: string, body: Record<string, unknown>) => Response) {
  const calls: { url: string; body: Record<string, unknown>; auth: string | null }[] = [];
  const impl = (async (url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    calls.push({ url, body, auth: new Headers(init.headers).get("authorization") });
    return handler(url, body);
  }) as unknown as typeof fetch;
  return { impl, calls };
}

const vec = (seed: number) =>
  Array.from({ length: EMBEDDING_DIMENSIONS }, (_, i) => (i === seed ? 1 : 0));

describe("embeddings (OpenAI)", () => {
  it("pede 1024 dimensões e devolve na ordem dos textos", async () => {
    const { impl, calls } = fakeFetch(() =>
      Response.json({
        data: [
          { index: 1, embedding: vec(1) },
          { index: 0, embedding: vec(0) },
        ],
        usage: { total_tokens: 12 },
      }),
    );
    const embed = openAIEmbedder({ apiKey: "k", baseURL: "http://fake/v1", fetchImpl: impl });
    const out = await embed(["um", "dois"]);
    expect(calls[0]!.url).toBe("http://fake/v1/embeddings");
    expect(calls[0]!.auth).toBe("Bearer k");
    expect(calls[0]!.body).toMatchObject({
      model: "text-embedding-3-small",
      input: ["um", "dois"],
      dimensions: 1024,
    });
    expect(out.vectors[0]![0]).toBe(1);
    expect(out.vectors[1]![1]).toBe(1);
    expect(out.tokens).toBe(12);
  });

  it("recusa tamanho errado e repassa erro HTTP sem a chave", async () => {
    const wrong = fakeFetch(() => Response.json({ data: [{ index: 0, embedding: [1, 2] }] }));
    await expect(openAIEmbedder({ apiKey: "k", fetchImpl: wrong.impl })(["x"])).rejects.toThrow(
      /tamanho/,
    );
    const down = fakeFetch(() => new Response("{}", { status: 429 }));
    const err = await openAIEmbedder({ apiKey: "segredo", fetchImpl: down.impl })(["x"]).catch(
      (e: unknown) => e,
    );
    expect(err).toBeInstanceOf(OpenAIHttpError);
    expect(String(err)).not.toContain("segredo");
  });

  it("lista vazia não chama a API", async () => {
    const { impl, calls } = fakeFetch(() => Response.json({}));
    expect(await openAIEmbedder({ apiKey: "k", fetchImpl: impl })([])).toEqual({
      vectors: [],
      tokens: 0,
    });
    expect(calls).toHaveLength(0);
  });
});

const SOURCE = `Contrato: 31/2026
Objeto: Reforma de escola infantil
Valor: R$ 20.000,00
Assinado em: 10/03/2026`;

describe("resumo em linguagem simples", () => {
  it("verificador aceita números do texto oficial e barra os inventados", () => {
    expect(
      verifySummary(
        "A prefeitura contratou a reforma de uma escola infantil por R$ 20.000,00, assinada em 10/03/2026.",
        SOURCE,
      ),
    ).toEqual([]);
    expect(verifySummary("A obra custa R$ 25.000,00.", SOURCE)).toEqual([
      "Número sem origem no texto oficial: 25000",
    ]);
    expect(verifySummary("", SOURCE)).toContain("Resumo vazio.");
    expect(verifySummary("Veja https://exemplo.org", SOURCE)).toContain(
      "Resumo não deve ter links.",
    );
    expect(verifySummary("a".repeat(901), SOURCE)[0]).toMatch(/mais de 900/);
  });

  it("rascunho pela OpenAI: manda o texto oficial como dado e confere o resultado", async () => {
    const { impl, calls } = fakeFetch(() =>
      Response.json({
        model: "gpt-fake",
        choices: [
          { message: { content: JSON.stringify({ resumo: "Reforma por R$ 99.000,00." }) } },
        ],
        usage: { prompt_tokens: 50, completion_tokens: 10 },
      }),
    );
    const draft = await draftPlainSummaryOpenAI(
      { apiKey: "k", baseURL: "http://fake/v1", fetchImpl: impl },
      { kind: "Contrato", title: "Contrato 31/2026", sourceText: SOURCE },
    );
    const sent = calls[0]!.body as { response_format: unknown; messages: { content: string }[] };
    expect(sent.response_format).toEqual({ type: "json_object" });
    expect(JSON.parse(sent.messages[1]!.content)).toEqual({
      tipo: "Contrato",
      titulo: "Contrato 31/2026",
      texto_oficial: SOURCE,
    });
    expect(draft.text).toBe("Reforma por R$ 99.000,00.");
    expect(draft.problems).toEqual(["Número sem origem no texto oficial: 99000"]);
    expect(draft.model).toBe("gpt-fake");
    expect(draft.usage).toEqual({ inputTokens: 50, outputTokens: 10 });
  });

  it("resposta fora do formato vira rascunho vazio com problema", async () => {
    const { impl } = fakeFetch(() =>
      Response.json({ choices: [{ message: { content: "texto solto" } }] }),
    );
    const draft = await draftPlainSummaryOpenAI(
      { apiKey: "k", fetchImpl: impl },
      { kind: "Contrato", title: "x", sourceText: SOURCE },
    );
    expect(draft.text).toBe("");
    expect(draft.problems).toEqual(["Resposta fora do formato."]);
  });
});

describe("o que muda para você", () => {
  const EMENTA =
    "Tipo e número: Projeto de Lei Complementar 6/2026\nEmenta: Amplia de quatro para vinte exercícios o período de incorporação gradual do acréscimo do IPTU.";

  it("usa o prompt de efeito e guarda um ponto por linha", async () => {
    const { impl, calls } = fakeFetch(() =>
      Response.json({
        choices: [
          {
            message: {
              content: JSON.stringify({
                pontos: [
                  "Afeta quem paga IPTU.",
                  "Se virar lei, o aumento seria dividido em mais anos.",
                ],
                sem_base: false,
              }),
            },
          },
        ],
      }),
    );
    const draft = await draftPlainSummaryOpenAI(
      { apiKey: "k", fetchImpl: impl },
      { kind: "Projeto de lei", title: "PLC 6/2026", sourceText: EMENTA, mode: "impact" },
    );
    const sent = calls[0]!.body as { messages: { content: string }[] };
    expect(sent.messages[0]!.content).toBe(BILL_IMPACT_PROMPT);
    expect(draft.text).toBe(
      "Afeta quem paga IPTU.\nSe virar lei, o aumento seria dividido em mais anos.",
    );
    expect(draft.problems).toEqual([]);
  });

  it("sem base vira a frase padrão, que pode ser publicada", async () => {
    const { impl } = fakeFetch(() =>
      Response.json({
        choices: [{ message: { content: JSON.stringify({ pontos: [], sem_base: true }) } }],
      }),
    );
    const draft = await draftPlainSummaryOpenAI(
      { apiKey: "k", fetchImpl: impl },
      {
        kind: "Projeto de lei",
        title: "x",
        sourceText: "Ementa: Altera dispositivos.",
        mode: "impact",
      },
    );
    expect(draft.text).toBe(IMPACT_NO_BASIS);
    expect(draft.problems).toEqual([]);
  });

  it("barra número inventado, ponto demais e ponto longo", () => {
    expect(verifyImpact("Se virar lei, o IPTU sobe 30%.", EMENTA)).toEqual([
      "Número sem origem no texto oficial: 30%",
    ]);
    expect(verifyImpact("Prazo passa de quatro para vinte anos.", EMENTA)).toEqual([]);
    expect(verifyImpact("a\nb\nc\nd", EMENTA)).toEqual([
      "Mais de 3 pontos: deixe só os principais.",
    ]);
    expect(verifyImpact("x".repeat(300), EMENTA)).toContain(
      "Ponto longo demais: use uma frase curta.",
    );
    expect(impactPoints("- um\n• dois\n\n três ")).toEqual(["um", "dois", "três"]);
  });
});

describe("resumo pelo OpenBot (webhook)", () => {
  it("manda as mesmas instruções e a entrada, com o token no cabeçalho", async () => {
    const seen: { headers?: HeadersInit; body: unknown }[] = [];
    const impl = (async (_url: string, init?: RequestInit) => {
      seen.push({ headers: init?.headers, body: JSON.parse(String(init?.body)) });
      return Response.json({ pontos: ["Afeta quem paga IPTU."], sem_base: false });
    }) as unknown as typeof fetch;
    const input = {
      kind: "Projeto de lei",
      title: "PLC 6/2026",
      sourceText: "Ementa: altera o IPTU.",
      mode: "impact" as const,
    };
    const draft = await draftPlainSummaryWebhook(
      { url: "https://bot.fake/hook", token: "t", fetchImpl: impl },
      input,
    );
    expect(seen[0]!.headers).toMatchObject({ authorization: "Bearer t" });
    expect(seen[0]!.body).toEqual(summaryWebhookPayload(input));
    expect(seen[0]!.body).toMatchObject({
      formato: SUMMARY_WEBHOOK_FORMAT,
      modo: "impacto",
      instrucoes: BILL_IMPACT_PROMPT,
      entrada: { tipo: "Projeto de lei", titulo: "PLC 6/2026", texto_oficial: input.sourceText },
    });
    expect(draft).toMatchObject({ text: "Afeta quem paga IPTU.", problems: [], model: "openbot" });
  });

  it("HTTP de erro lança (quem chama decide a reserva)", async () => {
    const impl = (async () => new Response("x", { status: 401 })) as unknown as typeof fetch;
    await expect(
      draftPlainSummaryWebhook(
        { url: "https://bot.fake/hook", token: "t", fetchImpl: impl },
        { kind: "Contrato", title: "x", sourceText: "y" },
      ),
    ).rejects.toThrow("OpenBot respondeu HTTP 401");
  });
});
