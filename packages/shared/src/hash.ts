import { createHash } from "node:crypto";

/** Serialização canônica (chaves ordenadas) para hash estável de conteúdo coletado. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const obj = value as Record<string, unknown>;
  return `{${Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`)
    .join(",")}}`;
}

export function contentHash(value: unknown): string {
  const payload = typeof value === "string" ? value : canonicalJson(value);
  return createHash("sha256").update(payload).digest("hex");
}

/** Chave de idempotência para um registro externo: fonte + id externo. */
export function dedupeKey(sourceSlug: string, externalId: string): string {
  return `${sourceSlug}:${externalId}`.toLowerCase();
}
