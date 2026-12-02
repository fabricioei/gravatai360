/**
 * Agente verificador: confere a resposta do Gravi antes de ela aparecer.
 * Regras (determinísticas, sem IA):
 *  1. toda fonte citada precisa ter vindo das ferramentas nesta conversa (nada de link inventado);
 *  2. todo valor em reais e todo número com 4+ dígitos da resposta precisa aparecer nos dados
 *     devolvidos pelas ferramentas (nada de número inventado ou calculado "de cabeça");
 *  3. resposta com dados precisa de ao menos uma fonte.
 */
export interface VerifierInput {
  answer: string;
  sources: string[];
  insufficient: boolean;
  allowedUrls: Set<string>;
  evidence: string;
}

export interface VerifierResult {
  ok: boolean;
  problems: string[];
}

/** Só dígitos (e vírgula decimal), para comparar "R$ 1.234,50" com "1234.5" ou "1.234,50". */
export function numberKey(raw: string) {
  const s = raw.replace(/[^\d.,]/g, "");
  let intPart = s;
  let dec = "";
  const m = /^(.*)[.,](\d{1,2})$/.exec(s);
  if (m && /[.,]/.test(s)) {
    intPart = m[1]!;
    dec = m[2]!;
  }
  intPart = intPart.replace(/[.,]/g, "").replace(/^0+(?=\d)/, "");
  dec = dec.replace(/0+$/, "");
  return dec ? `${intPart},${dec}` : intPart;
}

const MONEY = /R\$\s?\d[\d.]*(?:,\d{1,2})?/g;
const BIG_NUMBER =
  /(?<![\w/-])\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?(?![\w/])|(?<![\w/.,-])\d{4,}(?:,\d{1,2})?(?![\w/])/g;

export function extractFigures(text: string) {
  const found = new Set<string>();
  for (const m of text.matchAll(MONEY)) found.add(numberKey(m[0]));
  for (const m of text.matchAll(BIG_NUMBER)) {
    const n = m[0];
    // anos (1900-2100) e números de processo/projeto como "12/2025" não são valores
    if (/^(19|20|21)\d{2}$/.test(n)) continue;
    found.add(numberKey(n));
  }
  return [...found].filter(Boolean);
}

export function evidenceKeys(evidence: string) {
  const keys = new Set<string>();
  for (const m of evidence.matchAll(/\d[\d.,]*/g)) {
    keys.add(numberKey(m[0]));
    keys.add(m[0].replace(/\D/g, "").replace(/^0+(?=\d)/, ""));
  }
  return keys;
}

export function verifyAnswer(v: VerifierInput): VerifierResult {
  const problems: string[] = [];
  if (!v.answer.trim()) problems.push("Resposta vazia.");
  for (const url of v.sources) {
    if (!v.allowedUrls.has(url)) problems.push(`Fonte não veio dos dados consultados: ${url}`);
  }
  if (!v.insufficient && v.sources.length === 0) problems.push("Resposta sem nenhuma fonte.");
  const keys = evidenceKeys(v.evidence);
  for (const fig of extractFigures(v.answer)) {
    const digitsOnly = fig.replace(/\D/g, "");
    if (!keys.has(fig) && !keys.has(digitsOnly))
      problems.push(`Número sem origem nos dados: ${fig}`);
  }
  return { ok: problems.length === 0, problems };
}
