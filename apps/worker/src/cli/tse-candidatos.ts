/**
 * Converte o CSV de candidatos do TSE (consulta_cand_<ANO>_<UF>.csv) em arquivo de importação
 * g360.legislativo/v1 com os eleitos do município. O resultado é enviado em
 * /admin/importacao, onde passa por simulação, revisão humana e publicação.
 *
 *   pnpm tse:candidatos <arquivo.csv> --fonte <url da página do conjunto no TSE> \
 *     [--ano 2024] [--uf RS] [--municipio GRAVATAÍ] > eleitos.json
 *
 * O arquivo do TSE usa codificação Latin-1 e separador ";". Não acessa a rede nem o banco.
 */
import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";
import { TseCandidateCollector, TseHeaderError } from "@g360/collectors";

function arg(name: string, fallback?: string) {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
}
const file = process.argv[2];
const source = arg("fonte");
const year = Number(arg("ano", "2024"));
if (
  !file ||
  file.startsWith("--") ||
  !source ||
  !/^https:\/\//.test(source) ||
  !Number.isInteger(year)
) {
  process.stderr.write(
    "Uso: pnpm tse:candidatos <arquivo.csv> --fonte https://... [--ano 2024] [--uf RS] [--municipio GRAVATAÍ]\n",
  );
  process.exit(2);
}

const collector = new TseCandidateCollector({
  year,
  uf: arg("uf", "RS")!,
  municipality: arg("municipio", "GRAVATAÍ")!,
  sourceUrl: source,
  // Mandato municipal: 1º de janeiro do ano seguinte à eleição, por quatro anos (CF, art. 29).
  termStart: `${year + 1}-01-01`,
  termEnd: `${year + 4}-12-31`,
});

const encoding = (arg("codificacao", "latin1") as BufferEncoding) ?? "latin1";
const lines = createInterface({ input: createReadStream(file, { encoding }), crlfDelay: Infinity });
let first = true;
try {
  for await (const line of lines) {
    if (first) {
      collector.header(line);
      first = false;
    } else collector.row(line);
  }
} catch (e) {
  if (e instanceof TseHeaderError) {
    process.stderr.write(
      `${e.message}\nO formato do arquivo mudou ou não é o de candidatos. Nada foi gerado.\n`,
    );
    process.exit(1);
  }
  throw e;
}
const { data, summary } = collector.result();
process.stderr.write(
  `Linhas lidas: ${collector.rowsRead} · do município: ${collector.rowsMatched} · eleitos: prefeito ${summary.MAYOR}, vice ${summary.VICE_MAYOR}, vereadores ${summary.COUNCILOR}\n`,
);
if (collector.rowsMatched === 0)
  process.stderr.write(
    "Atenção: nenhuma linha do município. Confira --municipio e --uf (como no campo NM_UE).\n",
  );
process.stdout.write(`${JSON.stringify(data, null, 2)}\n`);
