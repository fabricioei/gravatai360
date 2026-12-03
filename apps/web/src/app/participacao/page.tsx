import type { Metadata } from "next";
import Link from "next/link";
import { ArrowDown, ArrowRight } from "lucide-react";
import {
  OPINION_TOPICS,
  PARTICIPATION_DAILY_LIMIT,
  formatDate,
  opinionTopicLabel,
} from "@g360/shared";
import { IndexList } from "@/components/index-list";
import { Initial } from "@/components/comment-thread";
import { OpinionForm } from "@/components/opinion-form";
import { Pager } from "@/components/procurement";
import { getViewer } from "@/lib/authz";
import { listOpinions, opinionCounts } from "@/lib/comments";
import { listIdeas, publicName } from "@/lib/participation";

export const metadata: Metadata = {
  title: "Participe",
  description:
    "Diga o que você acha de Gravataí, proponha ideias, pergunte aos representantes e avise problemas do bairro.",
};
export const dynamic = "force-dynamic";

const STEPS = [
  { title: "Você escreve", text: "Escolha um tema e conte o que acha, em poucas linhas." },
  {
    title: "A equipe revisa",
    text: "Tiramos ofensas, propaganda e dados pessoais. Nada aparece sem essa leitura.",
  },
  {
    title: "Vai para o mural",
    text: "Todo mundo pode ler. Mostramos só o seu primeiro nome.",
  },
];

const OTHER_WAYS = [
  {
    href: "/ideias",
    title: "Ideias para Gravataí",
    text: "Tem uma proposta? Publique e junte apoios de outros moradores.",
  },
  {
    href: "/minha-voz",
    title: "Pergunte a um político",
    text: "Mande uma pergunta a um vereador ou ao prefeito e acompanhe a resposta.",
  },
  {
    href: "/meu-bairro",
    title: "Problema no bairro",
    text: "Buraco, luz apagada, lixo: registre com foto e veja quem mais apoia.",
  },
  {
    href: "/consultas",
    title: "Consultas",
    text: "Diga se concorda com projetos em discussão. É só uma consulta, não uma votação.",
  },
];

const delay = (ms: number) => ({ "--d": `${ms}ms` }) as React.CSSProperties;

export default async function ParticipationPage({
  searchParams,
}: {
  searchParams: Promise<{ tema?: string; pagina?: string }>;
}) {
  const sp = await searchParams;
  const topic = OPINION_TOPICS.some((t) => t.slug === sp.tema) ? sp.tema : undefined;
  const page = Math.max(1, Math.min(500, Number(sp.pagina) || 1));
  const [viewer, mural, counts, ideas] = await Promise.all([
    getViewer(),
    listOpinions({ topic, page }).catch(() => ({ rows: [], total: 0, pages: 1 })),
    opinionCounts().catch(() => OPINION_TOPICS.map((t) => ({ ...t, count: 0 }))),
    listIdeas({ order: "apoios", page: 1 }).catch(() => ({ rows: [], total: 0, pages: 1 })),
  ]);
  const all = counts.reduce((n, c) => n + c.count, 0);
  const link = (p: number) => {
    const u = new URLSearchParams();
    if (topic) u.set("tema", topic);
    if (p > 1) u.set("pagina", String(p));
    const s = u.toString();
    return `/participacao${s ? `?${s}` : ""}#mural`;
  };
  const topIdeas = ideas.rows.slice(0, 3);

  return (
    <>
      {/* Abertura: a pergunta é o convite. */}
      <div className="container-page">
        <div className="border-b border-foreground/15 pb-12 pt-10 sm:pb-16 sm:pt-20">
          <p className="enter-fade label-mono flex items-center gap-2.5 text-muted-foreground">
            <span className="size-1.5 rounded-full bg-accent-strong" aria-hidden="true" />
            Participe
          </p>
          <h1 className="enter display mt-6 max-w-[14ch] text-balance">
            O que você acha de Gravataí?
          </h1>
          <div className="mt-8 grid gap-8 lg:grid-cols-12 lg:items-end">
            <p
              className="enter max-w-xl text-pretty text-lg leading-relaxed text-muted-foreground lg:col-span-7"
              style={delay(90)}
            >
              Conte o que está bom, o que precisa melhorar e o que você sugere. Sua opinião fica no
              mural, aberta para qualquer pessoa ler.
            </p>
            <div
              className="enter flex flex-wrap gap-3 lg:col-span-5 lg:justify-end"
              style={delay(160)}
            >
              <a
                href="#opinar"
                className="press inline-flex h-12 items-center gap-2 rounded-xl bg-foreground px-6 font-medium text-background transition-opacity hover:opacity-90"
              >
                Dar minha opinião
                <ArrowDown className="size-4" aria-hidden="true" />
              </a>
              <a
                href="#mural"
                className="press inline-flex h-12 items-center rounded-xl border border-border px-5 font-medium transition-colors hover:border-foreground/40"
              >
                Ler o mural
                {all > 0 && <span className="label-mono ml-2 text-muted-foreground">{all}</span>}
              </a>
            </div>
          </div>
        </div>

        {/* Como funciona: três passos, numa linha. */}
        <ol className="grid gap-6 border-b border-border py-8 sm:grid-cols-3 sm:gap-10 sm:py-10">
          {STEPS.map((s, i) => (
            <li key={s.title} className="enter flex gap-4" style={delay(220 + i * 80)}>
              <span className="label-mono pt-0.5 text-accent-strong" aria-hidden="true">
                {String(i + 1).padStart(2, "0")}
              </span>
              <span>
                <span className="block font-medium">{s.title}</span>
                <span className="mt-1 block text-pretty text-sm leading-relaxed text-muted-foreground">
                  {s.text}
                </span>
              </span>
            </li>
          ))}
        </ol>
        <p className="py-4 text-xs leading-relaxed text-muted-foreground">
          O Gravataí360 é independente: não é da Prefeitura nem da Câmara. O mural não abre
          protocolo nem substitui os canais oficiais de atendimento.
        </p>
      </div>

      {/* Mural */}
      <section
        id="mural"
        aria-labelledby="mural-titulo"
        className="container-page mt-16 scroll-mt-20 sm:mt-24"
      >
        <div className="flex flex-wrap items-end justify-between gap-4 border-t border-foreground/15 pt-5">
          <div>
            <p className="label-mono text-muted-foreground">Mural</p>
            <h2 id="mural-titulo" className="display-2 mt-4">
              O que os moradores dizem
            </h2>
          </div>
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {mural.total} {mural.total === 1 ? "opinião publicada" : "opiniões publicadas"}
            {topic ? ` em ${opinionTopicLabel(topic)}` : ""}
          </p>
        </div>

        <nav aria-label="Temas do mural" className="mt-6">
          <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
            {[{ slug: "", label: "Todos", count: all }, ...counts].map((t) => {
              const active = (topic ?? "") === t.slug;
              return (
                <li key={t.slug || "todos"} className="shrink-0">
                  <Link
                    href={t.slug ? `/participacao?tema=${t.slug}#mural` : "/participacao#mural"}
                    aria-current={active ? "page" : undefined}
                    className={`press inline-flex min-h-10 items-center gap-2 rounded-full border px-4 text-sm transition-colors ${
                      active
                        ? "border-foreground bg-foreground text-background"
                        : "border-border hover:border-foreground/40"
                    }`}
                  >
                    {t.label}
                    {t.count > 0 && (
                      <span className={active ? "text-background/70" : "text-muted-foreground"}>
                        {t.count}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        {mural.rows.length === 0 ? (
          <div className="mt-10 max-w-xl border-l-2 border-accent pl-5">
            <p className="text-lg font-medium">
              {topic
                ? "Ninguém falou deste tema ainda."
                : "O mural está esperando a primeira opinião."}
            </p>
            <p className="mt-1 text-muted-foreground">
              Que tal ser a primeira pessoa?{" "}
              <a
                href="#opinar"
                className="font-medium text-foreground underline underline-offset-4"
              >
                Escreva aqui
              </a>
              .
            </p>
          </div>
        ) : (
          <ul className="mt-10 gap-x-10 md:columns-2 xl:columns-3">
            {mural.rows.map((o) => (
              <li key={o.id} className="reveal mb-8 break-inside-avoid border-t border-border pt-5">
                <p className="label-mono text-accent-strong">
                  {opinionTopicLabel(o.targetId) ?? "Outro tema"}
                </p>
                <blockquote className="mt-3 whitespace-pre-line text-pretty text-lg leading-relaxed">
                  {o.body}
                </blockquote>
                <p className="mt-4 flex items-center gap-2.5 text-sm text-muted-foreground">
                  <Initial name={o.user.name} />
                  <span>
                    <span className="font-medium text-foreground">{publicName(o.user.name)}</span> ·{" "}
                    {formatDate(o.createdAt)}
                  </span>
                </p>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-4">
          <Pager page={page} pages={mural.pages} href={link} noun="opiniões" />
        </div>
      </section>

      {/* Escrever */}
      <section
        id="opinar"
        aria-labelledby="opinar-titulo"
        className="container-page mt-20 scroll-mt-20 sm:mt-28"
      >
        <div className="grid gap-x-10 gap-y-8 border-t border-foreground/15 pt-5 lg:grid-cols-12">
          <div className="reveal lg:col-span-4">
            <p className="label-mono text-muted-foreground">Sua vez</p>
            <h2 id="opinar-titulo" className="display-2 mt-4">
              Escreva sua opinião
            </h2>
            <ul className="mt-6 space-y-2 text-sm leading-relaxed text-muted-foreground">
              <li>Fale de ideias e serviços, não ataque pessoas.</li>
              <li>Não publique telefone, CPF ou endereço de ninguém.</li>
              <li>Até {PARTICIPATION_DAILY_LIMIT.comment} mensagens por dia, por pessoa.</li>
            </ul>
            <p className="mt-4 text-sm">
              <Link href="/termos" className="underline underline-offset-4">
                Regras de convivência
              </Link>
            </p>
          </div>
          <div className="lg:col-span-8">
            {viewer ? (
              <OpinionForm defaultTopic={topic} />
            ) : (
              <div className="max-w-xl space-y-4">
                <p className="text-lg leading-relaxed">
                  Para escrever no mural, entre com sua conta. É grátis e leva um minuto. Assim
                  evitamos robôs e mensagens repetidas.
                </p>
                <div className="flex flex-wrap gap-3">
                  <Link
                    href={`/entrar?retorno=${encodeURIComponent("/participacao#opinar")}`}
                    className="press inline-flex h-12 items-center gap-2 rounded-xl bg-foreground px-6 font-medium text-background"
                  >
                    Entrar e escrever
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Link>
                  <Link
                    href="/cadastrar"
                    className="press inline-flex h-12 items-center rounded-xl border border-border px-5 font-medium hover:border-foreground/40"
                  >
                    Criar conta
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Ideias mais apoiadas */}
      {topIdeas.length > 0 && (
        <section aria-labelledby="ideias-titulo" className="container-page mt-20 sm:mt-28">
          <div className="flex flex-wrap items-end justify-between gap-4 border-t border-foreground/15 pt-5">
            <div>
              <p className="label-mono text-muted-foreground">Ideias</p>
              <h2 id="ideias-titulo" className="display-2 mt-4">
                As mais apoiadas
              </h2>
            </div>
            <Link
              href="/ideias?ordem=apoios"
              className="group inline-flex min-h-11 items-center gap-2 font-medium underline decoration-foreground/25 underline-offset-[6px] hover:decoration-accent-strong"
            >
              Ver todas as ideias
              <ArrowRight
                className="size-4 transition-transform duration-200 group-hover:translate-x-1"
                aria-hidden="true"
              />
            </Link>
          </div>
          <ol className="mt-6 divide-y divide-border border-y border-border">
            {topIdeas.map((i, n) => (
              <li key={i.id} className="reveal">
                <Link
                  href={`/ideias/${i.id}`}
                  className="group flex items-baseline gap-4 py-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span
                    className="label-mono w-6 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  >
                    {String(n + 1).padStart(2, "0")}
                  </span>
                  <span className="min-w-0 flex-1 transition-transform duration-300 ease-[var(--ease-out)] [@media(hover:hover)]:group-hover:translate-x-1.5">
                    <span className="block text-xl font-medium tracking-[-0.02em]">{i.title}</span>
                    <span className="mt-1 block text-sm text-muted-foreground">
                      {i.category} · {i._count.supports}{" "}
                      {i._count.supports === 1 ? "apoio" : "apoios"}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* Outras formas */}
      <section aria-labelledby="outras" className="container-page mt-20 sm:mt-28">
        <div className="border-t border-foreground/15 pt-5">
          <p className="label-mono text-muted-foreground">Mais jeitos de participar</p>
          <h2 id="outras" className="display-2 mt-4">
            Quer ir além?
          </h2>
        </div>
        <IndexList items={OTHER_WAYS} className="mt-8" />
      </section>
    </>
  );
}
