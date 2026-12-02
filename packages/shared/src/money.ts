/**
 * Aritmética monetária determinística em centavos (bigint), sem ponto flutuante.
 * Usada por simuladores e indicadores; a IA nunca calcula valores por conta própria.
 */
export type Cents = bigint;

/** Converte "1234.56", "1.234,56" ou "1234,5" em centavos. Lança erro em formatos ambíguos. */
export function parseToCents(input: string | number): Cents {
  if (typeof input === "number") {
    if (!Number.isFinite(input)) throw new Error("Valor não finito");
    return BigInt(Math.round(input * 100));
  }
  let s = input.trim().replace(/^R\$\s*/, "");
  const negative = s.startsWith("-");
  if (negative) s = s.slice(1);
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) throw new Error(`Formato monetário inválido: ${input}`);
  const [int, frac = ""] = s.split(".");
  const cents = BigInt(int!) * 100n + BigInt(frac.padEnd(2, "0"));
  return negative ? -cents : cents;
}

export function centsToDecimalString(c: Cents): string {
  const neg = c < 0n;
  const abs = neg ? -c : c;
  const int = abs / 100n;
  const frac = (abs % 100n).toString().padStart(2, "0");
  return `${neg ? "-" : ""}${int}.${frac}`;
}

export function sumCents(values: Cents[]): Cents {
  return values.reduce((a, b) => a + b, 0n);
}

/** Variação percentual com 4 casas (ex.: 0.1234 = 12,34%). Retorna null quando a base é zero. */
export function percentChange(previous: Cents, current: Cents): number | null {
  if (previous === 0n) return null;
  const basisPoints = ((current - previous) * 1_000_000n) / previous;
  return Number(basisPoints) / 1_000_000;
}

/** Multiplica centavos por uma alíquota decimal expressa em string (ex.: "0.0085"), arredondando meio-para-cima. */
export function applyRate(base: Cents, rate: string): Cents {
  if (!/^\d+(\.\d{1,8})?$/.test(rate)) throw new Error(`Alíquota inválida: ${rate}`);
  const [i, f = ""] = rate.split(".");
  const scale = 10n ** BigInt(f.length);
  const r = BigInt(i!) * scale + BigInt(f || "0");
  const product = base * r;
  const q = product / scale;
  const rem = product % scale;
  return rem * 2n >= scale ? q + 1n : q;
}
