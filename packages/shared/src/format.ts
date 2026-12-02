/** Formatação padronizada (pt-BR, fuso America/Sao_Paulo). */
export const TIME_ZONE = "America/Sao_Paulo";
export const LOCALE = "pt-BR";

const brl = new Intl.NumberFormat(LOCALE, { style: "currency", currency: "BRL" });
const brlCompact = new Intl.NumberFormat(LOCALE, {
  style: "currency",
  currency: "BRL",
  notation: "compact",
  maximumFractionDigits: 1,
});
const pct = new Intl.NumberFormat(LOCALE, { style: "percent", maximumFractionDigits: 2 });

/** Aceita string decimal (Prisma Decimal serializado), number ou bigint. */
export function toNumber(value: string | number | bigint | { toString(): string }): number {
  const n = typeof value === "number" ? value : Number(value.toString());
  if (!Number.isFinite(n)) throw new Error(`Valor numérico inválido: ${String(value)}`);
  return n;
}

export function formatBRL(
  value: string | number | bigint | { toString(): string },
  compact = false,
): string {
  return (compact ? brlCompact : brl).format(toNumber(value));
}

export function formatPercent(ratio: number): string {
  return pct.format(ratio);
}

export function formatDate(
  date: Date | string,
  opts: Intl.DateTimeFormatOptions = { dateStyle: "long" },
): string {
  return new Intl.DateTimeFormat(LOCALE, { timeZone: TIME_ZONE, ...opts }).format(new Date(date));
}

/** Datas sem hora (colunas DATE, gravadas à meia-noite UTC): formata em UTC para não mudar o dia. */
export function formatDay(
  date: Date | string,
  opts: Intl.DateTimeFormatOptions = { dateStyle: "long" },
): string {
  return formatDate(date, { ...opts, timeZone: "UTC" });
}

export function formatDateTime(date: Date | string): string {
  return formatDate(date, { dateStyle: "short", timeStyle: "short" });
}

/** "há 5 minutos", "há 2 dias"… */
export function formatRelative(date: Date | string, now: Date = new Date()): string {
  const diffSec = Math.round((new Date(date).getTime() - now.getTime()) / 1000);
  const rtf = new Intl.RelativeTimeFormat(LOCALE, { numeric: "auto" });
  const abs = Math.abs(diffSec);
  if (abs < 60) return rtf.format(diffSec, "second");
  if (abs < 3600) return rtf.format(Math.round(diffSec / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diffSec / 3600), "hour");
  if (abs < 86400 * 30) return rtf.format(Math.round(diffSec / 86400), "day");
  if (abs < 86400 * 365) return rtf.format(Math.round(diffSec / (86400 * 30)), "month");
  return rtf.format(Math.round(diffSec / (86400 * 365)), "year");
}

/** Slug estável e sem acentos para URLs amigáveis. */
export function slugify(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 96);
}
