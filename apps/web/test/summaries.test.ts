import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { draftSummary, summaryAiConfig, summaryProviderLabel } = await import(
  "../src/lib/summaries"
);

// Texto FICTÍCIO, só para testar o fluxo.
const SOURCE = "Contrato: 31/2026\nObjeto: Reforma de escola\nValor: R$ 25.000,00";
const input = { kind: "Contrato", title: "Contrato 31/2026", sourceText: SOURCE };
const env = (e: Record<string, string>) => e as NodeJS.ProcessEnv;

function fetchBy(handlers: Record<string, () => Response | Promise<Response>>) {
  const hosts: string[] = [];
  const impl = (async (url: string | URL | Request) => {
    const host = new URL(String(url)).host;
    hosts.push(host);
    const h = handlers[host];
    if (!h) throw new Error(`sem rota para ${host}`);
    return h();
  }) as typeof fetch;
  return { impl, hosts };
}

const openaiOk = () =>
  Response.json({
    model: "gpt-fake",
    choices: [{ message: { content: JSON.stringify({ resumo: "Reforma por R$ 25.000,00." }) } }],
    usage: { prompt_tokens: 10, completion_tokens: 5 },
  });

describe("escolha de quem escreve os resumos", () => {
  it("sem SUMMARY_PROVIDER segue na OpenAI, como antes", () => {
    const cfg = summaryAiConfig(
      env({ OPENAI_API_KEY: "k", OPENBOT_GRAVI_URL: "https://bot", OPENBOT_GRAVI_TOKEN: "t" }),
    );
    expect(cfg?.provider).toBe("openai");
  });

  it("openbot reaproveita URL e token do Gravi, com a OpenAI de reserva", () => {
    const cfg = summaryAiConfig(
      env({
        SUMMARY_PROVIDER: "openbot",
        OPENAI_API_KEY: "k",
        OPENBOT_GRAVI_URL: "https://bot/g",
        OPENBOT_GRAVI_TOKEN: "t",
      }),
    )!;
    expect(cfg.provider).toBe("openbot");
    expect(cfg.openbot).toMatchObject({ url: "https://bot/g", token: "t" });
    expect(summaryProviderLabel(cfg)).toBe("OpenBot (OpenAI de reserva)");
  });

  it("URL e token próprios dos resumos têm preferência", () => {
    const cfg = summaryAiConfig(
      env({
        SUMMARY_PROVIDER: "openbot",
        OPENBOT_GRAVI_URL: "https://bot/g",
        OPENBOT_GRAVI_TOKEN: "t",
        OPENBOT_SUMMARY_URL: "https://bot/r",
        OPENBOT_SUMMARY_TOKEN: "r",
      }),
    )!;
    expect(cfg.openbot).toMatchObject({ url: "https://bot/r", token: "r" });
    expect(cfg.openai).toBeNull();
    expect(summaryProviderLabel(cfg)).toBe("OpenBot");
  });

  it("openbot sem URL cai na OpenAI; sem nada, desligado", () => {
    expect(
      summaryAiConfig(env({ SUMMARY_PROVIDER: "openbot", OPENAI_API_KEY: "k" }))?.provider,
    ).toBe("openai");
    expect(summaryAiConfig(env({ SUMMARY_PROVIDER: "openbot" }))).toBeNull();
    expect(summaryAiConfig(env({ OPENAI_API_KEY: "k", SUMMARIES_ENABLED: "false" }))).toBeNull();
  });
});

describe("rascunho pelo OpenBot", () => {
  const cfg = summaryAiConfig(
    env({
      SUMMARY_PROVIDER: "openbot",
      OPENAI_API_KEY: "k",
      OPENAI_BASE_URL: "https://openai.fake/v1",
      OPENBOT_GRAVI_URL: "https://bot.fake/hook",
      OPENBOT_GRAVI_TOKEN: "t",
    }),
  )!;

  it("usa o OpenBot e passa no mesmo verificador", async () => {
    const { impl, hosts } = fetchBy({
      "bot.fake": () => Response.json({ resumo: "Reforma da escola por R$ 99.000,00." }),
    });
    const d = await draftSummary(cfg, input, { fetchImpl: impl });
    expect(hosts).toEqual(["bot.fake"]);
    expect(d.model).toBe("openbot");
    expect(d.fallbackReason).toBeUndefined();
    expect(d.problems).toEqual(["Número sem origem no texto oficial: 99000"]);
  });

  it("OpenBot fora do ar: a OpenAI escreve e o motivo fica registrado", async () => {
    const { impl, hosts } = fetchBy({
      "bot.fake": () => new Response("x", { status: 502 }),
      "openai.fake": openaiOk,
    });
    const d = await draftSummary(cfg, input, { fetchImpl: impl });
    expect(hosts).toEqual(["bot.fake", "openai.fake"]);
    expect(d.model).toBe("gpt-fake");
    expect(d.problems).toEqual([]);
    expect(d.fallbackReason).toBe("OpenBot indisponível: OpenBot respondeu HTTP 502");
  });

  it("resposta fora do formato não troca de provedor: vira rascunho com problema", async () => {
    const { impl, hosts } = fetchBy({ "bot.fake": () => Response.json({ texto: "solto" }) });
    const d = await draftSummary(cfg, input, { fetchImpl: impl });
    expect(hosts).toEqual(["bot.fake"]);
    expect(d.text).toBe("");
    expect(d.problems).toEqual(["Resposta fora do formato."]);
  });

  it("sem OpenAI de reserva, a falha do OpenBot vira erro", async () => {
    const only = { ...cfg, openai: null };
    const { impl } = fetchBy({ "bot.fake": () => new Response("x", { status: 500 }) });
    await expect(draftSummary(only, input, { fetchImpl: impl })).rejects.toThrow(
      /^OpenBot indisponível/,
    );
  });
});
