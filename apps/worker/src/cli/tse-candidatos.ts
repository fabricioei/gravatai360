/**
 * Converte o CSV de candidatos do TSE (consulta_cand_<ANO>_<UF>.csv) em arquivo de importação
 * g360.legislativo/v1 com os eleitos do município. O resultado é enviado em
 * /admin/importacao, onde passa por simulação, revisão humana e publicação.
 *
 *   pnpm tse:candidatos <arquivo.csv> --fonte <url da página do conjunto no TSE> \
 *     [--ano 2024] [--uf RS] [--municipio GRAVATAÍ] \
 *     [--votos votacao_candidato_munzona_<ANO>_<UF>.csv --fonte-votos <url>] \
 *     [--bens bem_candidato_<ANO>_<UF>.csv --fonte-bens <url>] > eleitos.json
 *
 * Com --votos, soma os votos nominais de cada eleito no município. Com --bens, soma o valor e
 * conta os bens declarados (a descrição dos bens não é guardada). Cada arquivo extra exige a
 * página do conjunto de dados de onde foi baixado.
 *
 * O arquivo do TSE usa codificação Latin-1 e separador ";". Não acessa a rede nem o banco.
 */
import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";
import {
  TseAssetsAggregator,
  TseCandidateCollector,
  TseHeaderError,
  TseVotesAggregator,
  type TseElectionExtras,
} from "@g360/collectors";

function arg(name: string, fallback?: string) {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
}
const file = process.argv[2];
const source = arg("fonte");
const year = Number(arg("ano", "2024"));
const votesFile = arg("votos");
const votesSource = arg("fonte-votos");
const assetsFile = arg("bens");
const assetsSource = arg("fonte-bens");
const isUrl = (u?: string) => !!u && /^https:\/\//.test(u);
if (
  (votesFile && !isUrl(votesSource)) ||
  (assetsFile && !isUrl(assetsSource)) ||
  !file ||
  file.startsWith("--") ||
  !source ||
  !/^https:\/\//.test(source) ||
  !Number.isInteger(year)
) {
  process.stderr.write(
    "Uso: pnpm tse:candidatos <arquivo.csv> --fonte https://... [--ano 2024] [--uf RS] [--municipio GRAVATAÍ]\n" +
      "     [--votos <votacao_candidato_munzona.csv> --fonte-votos https://...]\n" +
      "     [--bens <bem_candidato.csv> --fonte-bens https://...]\n",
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
async function feed(
  path: string,
  what: string,
  sink: { header(line: string): void; row(line: string): void },
) {
  const lines = createInterface({
    input: createReadStream(path, { encoding }),
    crlfDelay: Infinity,
  });
  let first = true;
  try {
    for await (const line of lines) {
      if (first) {
        sink.header(line);
        first = false;
      } else sink.row(line);
    }
  } catch (e) {
    if (e instanceof TseHeaderError) {
      process.stderr.write(
        `${e.message}\nO formato do arquivo mudou ou não é o de ${what}. Nada foi gerado.\n`,
      );
      process.exit(1);
    }
    throw e;
  }
}

await feed(file, "candidatos", collector);
const extras: TseElectionExtras = {};
if (votesFile) {
  const votes = new TseVotesAggregator(collector.electedIds());
  await feed(votesFile, "votação por município e zona", votes);
  extras.votes = votes.result();
  extras.votesSourceUrl = votesSource;
  process.stderr.write(
    `Votos: ${votes.rowsMatched} linhas dos eleitos · ${extras.votes.size} eleitos com votos somados\n`,
  );
}
if (assetsFile) {
  const assets = new TseAssetsAggregator(collector.electedIds());
  await feed(assetsFile, "bens de candidatos", assets);
  extras.assets = assets.result();
  extras.assetsSourceUrl = assetsSource;
  process.stderr.write(
    `Bens: ${assets.rowsMatched} linhas dos eleitos · ${extras.assets.size} eleitos com bens declarados` +
      (assets.rowsInvalid ? ` · ${assets.rowsInvalid} linhas com valor ilegível, ignoradas` : "") +
      "\n",
  );
}
const { data, summary } = collector.result(extras);
process.stderr.write(
  `Linhas lidas: ${collector.rowsRead} · do município: ${collector.rowsMatched} · eleitos: prefeito ${summary.MAYOR}, vice ${summary.VICE_MAYOR}, vereadores ${summary.COUNCILOR}\n`,
);
if (collector.rowsMatched === 0)
  process.stderr.write(
    "Atenção: nenhuma linha do município. Confira --municipio e --uf (como no campo NM_UE).\n",
  );
process.stdout.write(`${JSON.stringify(data, null, 2)}\n`);
