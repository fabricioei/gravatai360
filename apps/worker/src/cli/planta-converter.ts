/**
 * Converte o texto do Anexo I da LC nº 16/2026 (Tabela XV, publicada no Diário Oficial nº 155, de
 * 03/12/2026) no arquivo da busca por rua do site (apps/web/src/data/planta-2027.json).
 *
 *   pnpm -s planta:converter <texto-do-diario.txt> > apps/web/src/data/planta-2027.json
 *
 * O texto vem do PDF extraído página a página, com marcadores "===== PAGINA N =====" (pypdf ou
 * pdftotext). Linhas fora do formato saem na saída de erro e fazem o comando falhar. Não acessa a rede
 * nem o banco.
 */
import { readFileSync } from "node:fs";
import { parsePlantaTabelaXV, plantaArquivo } from "@g360/collectors";

const file = process.argv[2];
if (!file) {
  process.stderr.write("Uso: pnpm -s planta:converter <texto-do-diario.txt>\n");
  process.exit(2);
}
const { trechos, recusadas } = parsePlantaTabelaXV(readFileSync(file, "utf8"));
for (const r of recusadas) process.stderr.write(`Recusada: ${r}\n`);
const arquivo = plantaArquivo(
  trechos,
  "Lei Complementar nº 16, de 1º de dezembro de 2026, Anexo I (Tabela XV)",
  "Diário Oficial do Município de Gravataí nº 155, de 03/12/2026, páginas 30 a 502",
);
process.stderr.write(
  `Trechos ${trechos.length}, logradouros ${arquivo.logradouros.length}, bairros ${arquivo.bairros.length}, recusadas ${recusadas.length}.\n`,
);
if (recusadas.length) process.exit(1);
process.stdout.write(`${JSON.stringify(arquivo)}\n`);
