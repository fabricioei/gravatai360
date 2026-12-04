/**
 * Lê o anexo .docx de uma lei (por exemplo, a planta genérica de valores da LC nº 16/2026) e mostra
 * como as tabelas vêm: quantas são, quantas linhas cada uma tem e as primeiras e últimas linhas.
 * Serve para conferir o formato real antes de importar. Não grava nada no banco.
 *
 *   pnpm -s planta:ler <link-do-anexo | arquivo.docx | página-da-lei> [--saida planta-tabelas.json]
 *
 * - Link do Dropbox: vira download direto (dl=1).
 * - Página HTML (por exemplo, o texto da lei no CESPRO): lista os links de anexo encontrados.
 * - --saida: grava todas as tabelas em JSON ({ fonte, lidoEm, tabelas: [{ linhas }] }).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { USER_AGENT, directDownloadUrl, docxTables } from "@g360/collectors";

const arg = process.argv[2];
const i = process.argv.indexOf("--saida");
const out = i > 0 ? process.argv[i + 1] : undefined;
if (!arg || arg.startsWith("--") || (i > 0 && !out)) {
  process.stderr.write(
    "Uso: pnpm -s planta:ler <link | arquivo.docx | página> [--saida arquivo.json]\n",
  );
  process.exit(2);
}

async function load(): Promise<Uint8Array | null> {
  if (!/^https?:\/\//.test(arg!)) return new Uint8Array(readFileSync(arg!));
  const url = directDownloadUrl(arg!);
  const res = await fetch(url, { headers: { "user-agent": USER_AGENT }, redirect: "follow" });
  if (!res.ok) throw new Error(`HTTP ${res.status} ao baixar ${url}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  if (isZip) return bytes;
  const html = new TextDecoder().decode(bytes);
  const links = new Set<string>();
  for (const m of html.matchAll(/https?:\/\/[^"'<>\s]+/g)) {
    if (/dropbox\.com|\.docx|\.pdf|\.xlsx/i.test(m[0])) links.add(m[0].replace(/&amp;/g, "&"));
  }
  process.stdout.write(
    links.size
      ? `Não é um .docx. Links de anexo achados na página:\n${[...links].map((l) => `  ${l}`).join("\n")}\n`
      : `Não é um .docx e a página não tem links de anexo (${bytes.length} bytes, ${res.headers.get("content-type")}).\n`,
  );
  return null;
}

const bytes = await load();
if (bytes) {
  const tables = docxTables(bytes);
  const total = tables.reduce((n, t) => n + t.rows.length, 0);
  process.stdout.write(`Tabelas: ${tables.length}. Linhas no total: ${total}.\n`);
  const show = (r: string[]) => `    | ${r.join(" | ")}\n`;
  tables.forEach((t, n) => {
    const cols = new Set(t.rows.map((r) => r.length));
    process.stdout.write(
      `\nTabela ${n + 1}: ${t.rows.length} linhas, colunas ${[...cols].join("/")}\n`,
    );
    if (n < 4 || n === tables.length - 1) {
      t.rows.slice(0, 8).forEach((r) => process.stdout.write(show(r)));
      if (t.rows.length > 11) process.stdout.write("    ...\n");
      t.rows.slice(Math.max(8, t.rows.length - 3)).forEach((r) => process.stdout.write(show(r)));
    }
  });
  if (out) {
    writeFileSync(
      out,
      JSON.stringify({
        fonte: arg,
        lidoEm: new Date().toISOString().slice(0, 10),
        tabelas: tables.map((t) => ({ linhas: t.rows })),
      }),
    );
    process.stdout.write(`\nGravado em ${out}.\n`);
  }
}
