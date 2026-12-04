import { unzipSync, strFromU8 } from "fflate";

/**
 * Lê as tabelas de um arquivo .docx (Office Open XML) sem dependências de Word: abre o zip,
 * pega word/document.xml e devolve o texto de cada célula, tabela por tabela.
 * Usado para anexos de lei publicados só em .docx (por exemplo, a planta de valores da LC 16/2026).
 */
export interface DocxTable {
  rows: string[][];
}

const ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&apos;": "'",
};

function decode(s: string) {
  return s
    .replace(/&(amp|lt|gt|quot|apos);/g, (m) => ENTITIES[m] ?? m)
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)));
}

function cellText(xml: string) {
  // Parágrafos dentro da célula viram espaço; tabulações também.
  const parts: string[] = [];
  for (const p of xml.split(/<\/w:p>/)) {
    const text = [...p.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:tab\/>/g)]
      .map((m) => (m[1] === undefined ? " " : decode(m[1])))
      .join("");
    if (text.trim()) parts.push(text.trim());
  }
  return parts.join(" ").replace(/\s+/g, " ").trim();
}

/** Extrai as tabelas do document.xml. Tabelas aninhadas não são esperadas e entram achatadas. */
export function docxTablesFromXml(xml: string): DocxTable[] {
  const tables: DocxTable[] = [];
  for (const t of xml.split(/<w:tbl>/).slice(1)) {
    const body = t.split(/<\/w:tbl>/)[0] ?? "";
    const rows: string[][] = [];
    for (const r of body.split(/<w:tr[\s>]/).slice(1)) {
      const cells = r
        .split(/<w:tc[\s>]/)
        .slice(1)
        .map((c) => cellText(c.split(/<\/w:tc>/)[0] ?? ""));
      if (cells.some((c) => c)) rows.push(cells);
    }
    tables.push({ rows });
  }
  return tables;
}

export function docxTables(bytes: Uint8Array): DocxTable[] {
  const files = unzipSync(bytes, { filter: (f) => f.name === "word/document.xml" });
  const doc = files["word/document.xml"];
  if (!doc) throw new Error("Arquivo não parece um .docx (falta word/document.xml).");
  return docxTablesFromXml(strFromU8(doc));
}

/** Link de compartilhamento do Dropbox → link de download direto. Outros links ficam iguais. */
export function directDownloadUrl(url: string) {
  const u = new URL(url);
  if (/(^|\.)dropbox\.com$/.test(u.hostname)) u.searchParams.set("dl", "1");
  return u.toString();
}
