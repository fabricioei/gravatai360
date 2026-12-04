import type { Metadata } from "next";
import Link from "next/link";
import { TAX_SOURCES, UFM, formatBRL } from "@g360/shared";
import { PageHeader } from "@/components/page-header";
import { QuickAnswers, TaxSources } from "@/components/tax";
import { PLANTA_TOTAL, buscarRua, type PlantaRuaView } from "@/lib/planta";

export const metadata: Metadata = {
  title: "Preço do metro quadrado na sua rua (IPTU 2027)",
  description:
    "Busque a sua rua na nova planta de valores do IPTU de Gravataí (Lei Complementar nº 16/2026) e veja o preço do metro quadrado do terreno em cada trecho.",
};

type Search = { rua?: string };

const field =
  "h-12 w-full min-w-0 rounded-2xl border border-border bg-surface px-4 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

const fmtUfm = (ufm: string) => Number(ufm).toLocaleString("pt-BR", { minimumFractionDigits: 4 });
/** UFM × preço em UFM, arredondado ao centavo, só para dar uma ideia em reais. */
const emReais = (ufm: string) => formatBRL(Math.round(Number(ufm) * Number(UFM.value) * 100) / 100);

const SMALL = new Set(["DE", "DA", "DO", "DAS", "DOS", "E"]);
const titulo = (s: string) =>
  s
    .toLowerCase()
    .split(" ")
    .map((w, i) =>
      i > 0 && SMALL.has(w.toUpperCase())
        ? w
        : w.replace(/^([^\p{L}]*)(\p{L})/u, (_, p: string, l: string) => p + l.toUpperCase()),
    )
    .join(" ");

function Rua({ r, open }: { r: PlantaRuaView; open: boolean }) {
  const igual = r.min === r.max;
  return (
    <li className="py-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <div className="min-w-0">
          <h3 className="text-lg font-semibold tracking-[-0.02em]">{titulo(r.nome)}</h3>
          <p className="text-sm text-muted-foreground">{titulo(r.bairro)}</p>
        </div>
        <p className="text-right tabular-nums">
          <span className="text-xl font-semibold tracking-[-0.03em]">
            {igual ? fmtUfm(r.min) : `${fmtUfm(r.min)} a ${fmtUfm(r.max)}`}
          </span>{" "}
          <span className="text-sm text-muted-foreground">UFM por m²</span>
          <span className="block text-sm text-muted-foreground">
            ≈ {igual ? emReais(r.min) : `${emReais(r.min)} a ${emReais(r.max)}`} por m²
          </span>
        </p>
      </div>
      <details className="mt-3" open={open}>
        <summary className="cursor-pointer text-sm font-medium text-accent-strong">
          Ver os {r.trechos.length} trechos
        </summary>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-sm tabular-nums">
            <caption className="sr-only">
              Trechos de {titulo(r.nome)}, {titulo(r.bairro)}
            </caption>
            <thead>
              <tr className="text-left text-muted-foreground">
                <th scope="col" className="py-2 pr-4 font-medium">
                  Seção
                </th>
                <th scope="col" className="py-2 pr-4 font-medium">
                  Lado
                </th>
                <th scope="col" className="py-2 pr-4 text-right font-medium">
                  UFM por m²
                </th>
                <th scope="col" className="py-2 text-right font-medium">
                  R$ por m² (UFM 2026)
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {r.trechos.map((t) => (
                <tr key={`${t.secao}${t.lado}`}>
                  <td className="py-2 pr-4">{t.secao}</td>
                  <td className="py-2 pr-4">{t.lado}</td>
                  <td className="py-2 pr-4 text-right">{fmtUfm(t.ufm)}</td>
                  <td className="py-2 text-right">{emReais(t.ufm)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </li>
  );
}

export default async function PlantaPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const q = (sp.rua ?? "").slice(0, 80).trim();
  const { total, ruas } = q ? buscarRua(q) : { total: 0, ruas: [] };
  const ufmTexto = UFM.value.replace(".", ",");

  return (
    <>
      <PageHeader
        eyebrow="IPTU 2027"
        title="Preço do metro quadrado na sua rua"
        description="A nova planta de valores fixa o preço do metro quadrado do terreno em cada trecho de rua da cidade. Busque a sua."
      />

      <div className="container-page space-y-16 py-8 sm:space-y-24 sm:py-12">
        <section aria-labelledby="busca" className="space-y-6">
          <h2 id="busca" className="sr-only">
            Buscar rua
          </h2>
          <form method="get" action="/impostos/iptu/planta#resultado" className="panel p-5 sm:p-8">
            <label htmlFor="rua" className="text-sm font-semibold">
              Nome da rua (pode incluir o bairro)
            </label>
            <div className="mt-2 flex flex-col gap-3 sm:flex-row">
              <input
                id="rua"
                name="rua"
                type="search"
                autoComplete="off"
                placeholder="Ex.: Júlio Verne ou Euclides Linck"
                defaultValue={q}
                className={field}
                required
              />
              <button
                type="submit"
                className="press h-12 shrink-0 rounded-full bg-foreground px-8 text-base font-medium text-background"
              >
                Buscar
              </button>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              {PLANTA_TOTAL.trechos.toLocaleString("pt-BR")} trechos de{" "}
              {PLANTA_TOTAL.logradouros.toLocaleString("pt-BR")} ruas em {PLANTA_TOTAL.bairros}{" "}
              bairros, como publicados no Diário Oficial. Nada do que você digita é guardado.
            </p>
          </form>

          <div id="resultado" aria-live="polite" className="space-y-4">
            {q && total === 0 && (
              <p className="border-t border-border pt-6 leading-relaxed">
                Nenhuma rua com “{q}” na planta. Tente só uma parte do nome, sem o tipo (rua,
                avenida), ou confira a grafia no carnê.
              </p>
            )}
            {total > 0 && (
              <>
                <p className="text-sm text-muted-foreground">
                  {total === 1
                    ? "1 resultado."
                    : total > ruas.length
                      ? `Mostrando ${ruas.length} de ${total} resultados. Inclua o bairro para achar mais rápido.`
                      : `${total} resultados.`}
                </p>
                <ul className="divide-y divide-border border-y border-border">
                  {ruas.map((r) => (
                    <Rua key={`${r.codigo}-${r.bairro}`} r={r} open={ruas.length === 1} />
                  ))}
                </ul>
              </>
            )}
          </div>
        </section>

        <QuickAnswers
          id="como-ler"
          title="Como ler este número"
          rows={[
            {
              q: "O que é este valor?",
              a: "É o preço do metro quadrado do terreno naquele trecho da rua, fixado pela Lei Complementar nº 16/2026 (Tabela XV). Ele vale para o IPTU a partir de 2027.",
            },
            {
              q: "Por que está em UFM?",
              a: (
                <>
                  A lei fixa os preços em UFM (Unidade Fiscal Municipal), que é corrigida todo ano.
                  O valor em reais desta página usa a UFM de 2026, de R$ {ufmTexto}; a de 2027 é
                  definida por decreto da Prefeitura.
                </>
              ),
            },
            {
              q: "O que são seção e lado?",
              a: "A planta divide a rua em seções e lados (D e E), como no cadastro da Prefeitura. Quando uma rua tem preços diferentes, o do seu imóvel depende do trecho em que ele fica.",
            },
            {
              q: "É o valor venal do meu imóvel?",
              a: (
                <>
                  Não. O preço do m² do terreno é uma parte da conta. A Prefeitura também considera
                  a área e as características do terreno e, se houver casa ou prédio, o valor da
                  construção (arts. 179 e 180 do Código Tributário). O valor venal certo vem no
                  carnê; com ele, use o{" "}
                  <Link
                    href="/impostos/simulador"
                    className="font-medium text-accent-strong underline underline-offset-4"
                  >
                    simulador de IPTU 2027
                  </Link>
                  .
                </>
              ),
            },
          ]}
          footer="Respostas a partir da Lei Complementar nº 16/2026 e do Código Tributário (LC nº 09/2023). Não é opinião do portal."
        />

        <TaxSources
          sources={[TAX_SOURCES.lc16, TAX_SOURCES.ufm2026]}
          extra={
            <>
              {" "}
              A tabela de preços foi lida do Anexo I (Tabela XV) da LC nº 16/2026, publicado no
              Diário Oficial do Município nº 155, de 3 de dezembro de 2026, páginas 30 a 502. Em
              caso de diferença, vale o Diário Oficial.
            </>
          }
        />
      </div>
    </>
  );
}
