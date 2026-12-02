import http from "node:http";
import type { AddressInfo } from "node:net";
import Anthropic from "@anthropic-ai/sdk";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  askGravi,
  askGraviOpenAI,
  askGraviWebhook,
  questionToQuery,
  type GraviDeps,
} from "../src";

const deps: GraviDeps = {
  search: async () => [
    {
      kind: "contract",
      title: "Contrato 7/2025",
      snippet: "Merenda escolar",
      url: "/contratos/c7",
      date: "2025-03-01",
    },
  ],
  procurement: async () => null,
  contract: async (id) => ({ url: `/contratos/${id}`, numero: "7/2025", valor: "48250.90" }),
};

/** API de mensagens falsa: busca, detalha o contrato e responde com o valor (ou inventa, se pedido). */
let server: http.Server;
let baseURL = "";
beforeAll(async () => {
  server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const r = JSON.parse(body);
      const calls = r.messages.filter((m: { role: string }) => m.role === "assistant").length;
      const question = r.messages[0].content as string;
      const invent = question.includes("inventar");
      const steps = [
        { name: "buscar_no_site", input: { consulta: "merenda" } },
        { name: "detalhar_contrato", input: { id: "c7" } },
        {
          name: "responder",
          input: {
            resposta: invent
              ? "O contrato vale R$ 99.000,00."
              : "O contrato 7/2025 vale R$ 48.250,90.",
            fontes: ["/contratos/c7"],
            periodo_referencia: "2025",
            dados_insuficientes: false,
          },
        },
      ];
      const step = steps[calls];
      const content = step
        ? [{ type: "tool_use", id: `toolu_${calls}`, ...step }]
        : [{ type: "text", text: "Pronto." }];
      res.setHeader("content-type", "application/json");
      res.end(
        JSON.stringify({
          id: `msg_${calls}`,
          type: "message",
          role: "assistant",
          model: "mock",
          content,
          stop_reason: step ? "tool_use" : "end_turn",
          stop_sequence: null,
          usage: {
            input_tokens: 10,
            output_tokens: 5,
            cache_read_input_tokens: 0,
            cache_creation_input_tokens: 0,
          },
        }),
      );
    });
  });
  await new Promise<void>((ok) => server.listen(0, ok));
  baseURL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => server.close());

describe("Gravi com Claude (API falsa)", () => {
  const client = () => new Anthropic({ apiKey: "teste", baseURL, maxRetries: 0 });
  it("responde com fonte e valor conferidos", async () => {
    const r = await askGravi(client(), "Quanto custa o contrato da merenda?", deps);
    expect(r.status).toBe("answered");
    expect(r.sources).toEqual(["/contratos/c7"]);
    expect(r.usage.inputTokens).toBeGreaterThan(0);
  });
  it("barra valor inventado", async () => {
    const r = await askGravi(client(), "Pode inventar o valor?", deps);
    expect(r.status).toBe("unverified");
    expect(r.problems.join()).toMatch(/Número sem origem/);
  });
});

describe("Gravi por webhook (OpenBot)", () => {
  it("monta a busca com palavras-chave", () => {
    expect(questionToQuery("Quais são os contratos de merenda escolar?")).toBe(
      "contratos or merenda or escolar",
    );
  });
  it("envia pergunta e dados e confere a resposta", async () => {
    let sent: { dados: unknown[]; pergunta: string } | null = null;
    const fetchImpl = (async (_url: string, init: RequestInit) => {
      sent = JSON.parse(String(init.body));
      expect((init.headers as Record<string, string>).authorization).toBe("Bearer tk");
      return new Response(
        JSON.stringify({
          resposta: "O contrato 7/2025 vale R$ 48.250,90.",
          fontes: ["/contratos/c7"],
          periodo_referencia: "2025",
          dados_insuficientes: false,
        }),
      );
    }) as typeof fetch;
    const r = await askGraviWebhook(
      { url: "http://x", token: "tk", fetchImpl },
      "contrato merenda",
      deps,
    );
    expect(r.status).toBe("answered");
    expect(sent!.dados.length).toBe(2);
  });
  it("resposta fora do formato vira erro, sem mostrar texto", async () => {
    const fetchImpl = (async () => new Response("oi")) as unknown as typeof fetch;
    const r = await askGraviWebhook(
      { url: "http://x", token: "tk", fetchImpl },
      "contrato merenda",
      deps,
    );
    expect(r.status).toBe("error");
    expect(r.answer).toBeNull();
  });
});

describe("Gravi pela OpenAI (fetch falso)", () => {
  const reply = (content: string, status = 200) =>
    (async (url: string, init: RequestInit) => {
      expect(url).toBe("https://api.openai.com/v1/chat/completions");
      expect((init.headers as Record<string, string>).authorization).toBe("Bearer sk-teste");
      const req = JSON.parse(String(init.body));
      expect(req.response_format).toEqual({ type: "json_object" });
      expect(JSON.parse(req.messages[1].content).formato).toBe("g360.gravi/v1");
      return new Response(
        JSON.stringify({
          model: "gpt-teste",
          choices: [{ message: { content } }],
          usage: { prompt_tokens: 100, completion_tokens: 20 },
        }),
        { status },
      );
    }) as unknown as typeof fetch;

  it("responde com fonte e valor conferidos", async () => {
    const r = await askGraviOpenAI(
      {
        apiKey: "sk-teste",
        fetchImpl: reply(
          JSON.stringify({
            resposta: "O contrato 7/2025 vale R$ 48.250,90.",
            fontes: ["/contratos/c7"],
            periodo_referencia: "2025",
            dados_insuficientes: false,
          }),
        ),
      },
      "contrato merenda",
      deps,
    );
    expect(r.status).toBe("answered");
    expect(r.model).toBe("gpt-teste");
    expect(r.usage.inputTokens).toBe(100);
  });
  it("barra valor inventado", async () => {
    const r = await askGraviOpenAI(
      {
        apiKey: "sk-teste",
        fetchImpl: reply(
          JSON.stringify({
            resposta: "O contrato vale R$ 99.000,00.",
            fontes: ["/contratos/c7"],
            periodo_referencia: "2025",
            dados_insuficientes: false,
          }),
        ),
      },
      "contrato merenda",
      deps,
    );
    expect(r.status).toBe("unverified");
    expect(r.answer).toBe("O contrato vale R$ 99.000,00.");
  });
  it("texto fora de JSON vira erro, sem mostrar texto", async () => {
    const r = await askGraviOpenAI(
      { apiKey: "sk-teste", fetchImpl: reply("Claro! Aqui está...") },
      "contrato merenda",
      deps,
    );
    expect(r.status).toBe("error");
    expect(r.answer).toBeNull();
  });
  it("HTTP de erro vira exceção com o status, sem a chave", async () => {
    await expect(
      askGraviOpenAI({ apiKey: "sk-teste", fetchImpl: reply("{}", 401) }, "contrato merenda", deps),
    ).rejects.toThrow(/HTTP 401/);
  });
});
