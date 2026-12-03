// Servidores FALSOS para os testes E2E do Gravi (nenhuma chamada real, nenhum custo):
//  - /gravi imita o webhook do OpenBot (formato g360.gravi/v1);
//  - /v1/messages imita a API de mensagens da Anthropic;
//  - /v1/chat/completions e /v1/embeddings imitam a OpenAI (rascunho de resumo e busca por significado).
// Roteiro fixo: 1) busca no site; 2) responde citando o primeiro resultado. Se a pergunta tiver
// "inventar", responde com um valor que não veio dos dados, para provar que o verificador barra.
import { createHash } from "node:crypto";
import http from "node:http";

const PORT = Number(process.env.MOCK_ANTHROPIC_PORT ?? 3199);
let n = 0;
const msg = (content, stop_reason) => ({
  id: `msg_mock_${++n}`,
  type: "message",
  role: "assistant",
  model: "mock-model",
  content,
  stop_reason,
  stop_sequence: null,
  usage: {
    input_tokens: 100,
    output_tokens: 20,
    cache_read_input_tokens: 0,
    cache_creation_input_tokens: 0,
  },
});
const textOf = (c) => (typeof c === "string" ? c : c.map((b) => b.text ?? "").join(" "));

function openbot(req, res, r) {
  res.setHeader("content-type", "application/json");
  if (req.headers.authorization !== "Bearer e2e-token") {
    res.statusCode = 401;
    return res.end("{}");
  }
  if (r.pergunta.includes("fora do ar")) {
    res.statusCode = 503;
    return res.end("{}");
  }
  const first = r.dados.find((d) => d.url);
  const invent = r.pergunta.includes("inventar");
  res.end(
    JSON.stringify({
      resposta: invent
        ? "A vereadora gastou R$ 9.999.999,00."
        : `Encontrei ${first.title} entre os dados publicados.`,
      fontes: [first.url],
      periodo_referencia: "Dados publicados no site",
      dados_insuficientes: false,
    }),
  );
}

// Resumo falso montado só com linhas do texto oficial (o verificador aceita).
function openaiChat(req, res, r) {
  res.setHeader("content-type", "application/json");
  if (req.headers.authorization !== "Bearer e2e-openai") {
    res.statusCode = 401;
    return res.end("{}");
  }
  const input = JSON.parse(r.messages.at(-1).content);
  const line = (k) => new RegExp(`^${k}: (.+)$`, "m").exec(input.texto_oficial)?.[1];
  // "O que muda para você": um ponto montado com a ementa (sem número novo).
  if (r.messages[0].content.includes("como um projeto da Câmara")) {
    const ementa = line("Ementa") ?? input.titulo;
    return res.end(
      JSON.stringify({
        model: "mock-openai",
        choices: [
          {
            message: {
              content: JSON.stringify({
                pontos: [`Se virar lei, muda o seguinte: ${ementa.toLowerCase()}.`],
                sem_base: false,
              }),
            },
          },
        ],
        usage: { prompt_tokens: 120, completion_tokens: 30 },
      }),
    );
  }
  const resumo = `${input.tipo} para ${(line("Objeto") ?? input.titulo).toLowerCase()}${
    line("Valor") ? `, no valor de ${line("Valor")}` : ""
  }.`;
  res.end(
    JSON.stringify({
      model: "mock-openai",
      choices: [{ message: { content: JSON.stringify({ resumo }) } }],
      usage: { prompt_tokens: 120, completion_tokens: 30 },
    }),
  );
}

// Embedding falso: cada palavra liga uma posição do vetor de 1024 dimensões.
function openaiEmbeddings(req, res, r) {
  res.setHeader("content-type", "application/json");
  const vec = (t) => {
    const v = new Array(1024).fill(0);
    const words =
      t
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .match(/[a-z]{4,}/g) ?? [];
    for (const w of words) v[createHash("md5").update(w).digest().readUInt16BE(0) % 1024] = 1;
    const n = Math.sqrt(v.reduce((a, x) => a + x * x, 0)) || 1;
    return v.map((x) => x / n);
  };
  res.end(
    JSON.stringify({
      data: r.input.map((t, index) => ({ index, embedding: vec(t) })),
      usage: { total_tokens: r.input.length * 5 },
    }),
  );
}

http
  .createServer((req, res) => {
    if (req.method === "GET") return res.end("ok");
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const r = JSON.parse(body);
      if (req.url === "/gravi") return openbot(req, res, r);
      if (req.url === "/v1/chat/completions") return openaiChat(req, res, r);
      if (req.url === "/v1/embeddings") return openaiEmbeddings(req, res, r);
      const question = textOf(r.messages[0].content);
      const results = r.messages
        .filter((m) => m.role === "user" && Array.isArray(m.content))
        .flatMap((m) => m.content.filter((b) => b.type === "tool_result"));
      const assistantCalls = r.messages
        .filter((m) => m.role === "assistant")
        .flatMap((m) => m.content.filter((b) => b.type === "tool_use"));
      let out;
      if (assistantCalls.some((c) => c.name === "responder")) {
        out = msg([{ type: "text", text: "Pronto." }], "end_turn");
      } else if (results.length === 0) {
        out = msg(
          [
            {
              type: "tool_use",
              id: "toolu_1",
              name: "buscar_no_site",
              input: { consulta: "Alfa" },
            },
          ],
          "tool_use",
        );
      } else {
        const raw = textOf(results[0].content);
        const url = /"url":"([^"]+)"/.exec(raw)?.[1];
        const invent = question.includes("inventar");
        out = msg(
          [
            {
              type: "tool_use",
              id: "toolu_2",
              name: "responder",
              input: {
                resposta: invent
                  ? "A vereadora gastou R$ 9.999.999,00."
                  : "Encontrei a Vereadora Teste Alfa entre os representantes publicados.",
                fontes: url ? [url] : [],
                periodo_referencia: "Dados publicados no site",
                dados_insuficientes: !url,
              },
            },
          ],
          "tool_use",
        );
      }
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify(out));
    });
  })
  .listen(PORT, () => console.log(`mock anthropic :${PORT}`));
