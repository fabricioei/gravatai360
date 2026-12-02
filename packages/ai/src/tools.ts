import { z } from "zod";
import { betaZodTool } from "@anthropic-ai/sdk/helpers/beta/zod";
import { formatBRL, parseToCents } from "@g360/shared";

/** O que o Gravi consegue consultar. Implementado no app com as mesmas regras de visibilidade das páginas. */
export interface GraviDeps {
  search(
    query: string,
    kinds?: string[],
  ): Promise<{ kind: string; title: string; snippet: string; url: string; date: string | null }[]>;
  procurement(id: string): Promise<(Record<string, unknown> & { url: string }) | null>;
  contract(id: string): Promise<(Record<string, unknown> & { url: string }) | null>;
}

export interface FinalAnswer {
  resposta: string;
  fontes: string[];
  periodo_referencia: string;
  dados_insuficientes: boolean;
}

/** Guarda tudo o que as ferramentas devolveram: base para o verificador. */
export class Evidence {
  urls = new Set<string>();
  texts: string[] = [];
  add(value: unknown) {
    const text = JSON.stringify(value);
    this.texts.push(text);
    for (const m of text.matchAll(/"url":"([^"]+)"/g)) this.urls.add(m[1]!);
  }
  get text() {
    return this.texts.join("\n");
  }
}

const KINDS = [
  "representative",
  "bill",
  "law",
  "procurement",
  "contract",
  "supplier",
  "idea",
  "question",
  "report",
  "document",
] as const;

const ID = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z0-9_-]+$/);

export function graviTools(deps: GraviDeps, evidence: Evidence, out: { final?: FinalAnswer }) {
  const json = (v: unknown) => {
    evidence.add(v);
    return JSON.stringify(v);
  };
  return [
    betaZodTool({
      name: "buscar_no_site",
      description:
        "Busca nos dados publicados do Gravataí360 (representantes, projetos de lei, leis, licitações, contratos, fornecedores, ideias, perguntas, problemas do bairro e documentos oficiais). Devolve título, trecho, data e URL de cada resultado.",
      inputSchema: z.object({
        consulta: z.string().min(2).max(200).describe("Palavras-chave em português"),
        tipos: z.array(z.enum(KINDS)).max(10).optional().describe("Filtrar por tipo de dado"),
      }),
      run: async ({ consulta, tipos }) => {
        const hits = await deps.search(consulta, tipos);
        return json(hits.length ? hits.slice(0, 12) : { resultados: 0 });
      },
    }),
    betaZodTool({
      name: "detalhar_licitacao",
      description:
        "Dados completos de uma licitação pelo id (o id está no final da URL /licitacoes/<id>).",
      inputSchema: z.object({ id: ID }),
      run: async ({ id }) =>
        json((await deps.procurement(id)) ?? { erro: "Licitação não encontrada." }),
    }),
    betaZodTool({
      name: "detalhar_contrato",
      description:
        "Dados completos de um contrato pelo id (o id está no final da URL /contratos/<id>).",
      inputSchema: z.object({ id: ID }),
      run: async ({ id }) =>
        json((await deps.contract(id)) ?? { erro: "Contrato não encontrado." }),
    }),
    betaZodTool({
      name: "somar_valores",
      description:
        'Soma valores em reais com precisão de centavos. Use valores copiados das ferramentas, no formato "1234.56".',
      inputSchema: z.object({
        valores: z
          .array(z.string().regex(/^-?\d+(\.\d{1,2})?$/))
          .min(1)
          .max(200),
      }),
      run: async ({ valores }) => {
        const total = valores.reduce((acc, v) => {
          const neg = v.startsWith("-");
          const c = parseToCents(neg ? v.slice(1) : v);
          return acc + (neg ? -c : c);
        }, 0n);
        const sign = total < 0n ? "-" : "";
        const abs = total < 0n ? -total : total;
        const plain = `${abs / 100n}.${(abs % 100n).toString().padStart(2, "0")}`;
        return json({
          total: `${sign}${plain}`,
          total_formatado: `${sign}${formatBRL(plain)}`,
          parcelas: valores.length,
        });
      },
    }),
    betaZodTool({
      name: "responder",
      description:
        "Entrega a resposta final ao morador. Chame uma única vez, no fim. fontes = URLs exatamente como vieram das ferramentas.",
      inputSchema: z.object({
        resposta: z.string().min(1).max(4000),
        fontes: z.array(z.string().max(500)).max(10),
        periodo_referencia: z.string().max(200),
        dados_insuficientes: z.boolean(),
      }),
      run: async (input) => {
        out.final ??= input;
        return "Resposta registrada.";
      },
    }),
  ];
}
