/**
 * Lê na pergunta, sem IA, se ela pede contratos ou licitações, de qual órgão e de que ano.
 * Ex.: "Quais contratos a Câmara assinou em 2022?" → contratos, Câmara, [2022].
 * O site usa isso para filtrar os dados antes de mandar ao agente (o agente nunca filtra nada).
 */
export interface QuestionIntent {
  kinds: ("contract" | "procurement")[];
  agency: "camara" | "prefeitura" | null;
  years: number[];
}

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

export function parseIntent(question: string, now = new Date()): QuestionIntent {
  const q = norm(question);
  const kinds: QuestionIntent["kinds"] = [];
  if (/\bcontrat/.test(q) || /\baditivo/.test(q)) kinds.push("contract");
  if (
    /\b(licitac|licitou|licitar|pregao|pregoes|edital|editais|concorrencia|dispensa|tomada de preco)/.test(
      q,
    )
  )
    kinds.push("procurement");

  const camara = /\b(camara|vereador|vereadora|vereadores|legislativ)/.test(q) || /\bcm\b/.test(q);
  const prefeitura =
    /\b(prefeitura|prefeito|prefeita|executivo|secretaria)/.test(q) ||
    /\bpm\b/.test(q) ||
    /\b(o|do|pelo|ao) municipio\b/.test(q);
  const agency = camara && !prefeitura ? "camara" : prefeitura && !camara ? "prefeitura" : null;

  const current = now.getFullYear();
  const years = new Set<number>();
  const range = /\b(?:entre|de)\s+((?:19|20)\d\d)\s+(?:e|a|ate)\s+((?:19|20)\d\d)\b/.exec(q);
  if (range) {
    const [a, b] = [Number(range[1]), Number(range[2])].sort((x, y) => x - y) as [number, number];
    for (let y = a; y <= Math.min(b, a + 10); y++) years.add(y);
  }
  for (const m of q.matchAll(/(?<![\d/.,-])((?:19|20)\d\d)(?![\d/.,])/g)) years.add(Number(m[1]));
  if (/\beste ano\b|\bneste ano\b|\bano atual\b/.test(q)) years.add(current);
  if (/\bano passado\b/.test(q)) years.add(current - 1);
  return {
    kinds,
    agency,
    years: [...years].filter((y) => y >= 1990 && y <= current + 1).sort(),
  };
}

const AGENCY_LABEL = { camara: "da Câmara", prefeitura: "da Prefeitura" } as const;

/** Descrição do filtro aplicado, que vai junto com os dados ao agente. */
export function describeFilter(
  kind: "contract" | "procurement",
  agency: QuestionIntent["agency"],
  years: number[],
) {
  return [
    kind === "contract" ? "Contratos" : "Licitações",
    agency ? AGENCY_LABEL[agency] : null,
    years.length
      ? `${kind === "contract" ? "assinados" : "publicadas ou abertas"} em ${years.join(", ")}`
      : null,
  ]
    .filter(Boolean)
    .join(" ");
}
