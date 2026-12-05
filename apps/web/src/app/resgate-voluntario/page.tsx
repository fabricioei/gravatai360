import type { Metadata } from "next";
import Link from "next/link";
import QRCode from "qrcode";
import {
  Ambulance,
  ArrowRight,
  ClipboardCheck,
  ExternalLink,
  FilePen,
  FileSearch,
  Gavel,
  Scale,
  Settings,
  Siren,
  Stamp,
  Target,
  Users,
  Vote,
  Wallet,
  CalendarClock,
  FileText,
  HeartHandshake,
  ImagePlus,
  Megaphone,
  PenLine,
  Phone,
  Share2,
  ShieldCheck,
} from "lucide-react";
import { buttonVariants, cn } from "@g360/ui";
import {
  RESCUE,
  RESCUE_GROUPS,
  RESCUE_IMPACT,
  RESCUE_INSTITUTIONS,
  RESCUE_PILLARS,
  RESCUE_STEP_STATUS_LABEL,
  formatDate,
  formatDay,
  dailyCumulative,
} from "@g360/shared";
import { prisma } from "@g360/database";
import { ShareButton } from "@/components/bill/share-button";
import { SectionHead } from "@/components/section-head";
import { FrameStudio } from "@/components/resgate/frame-studio";
import { MuralForm, PetitionForm, SuggestionForm } from "@/components/resgate/forms";
import {
  ApprovedSuggestions,
  CommitmentsRadar,
  CouncilorsPanel,
  DocumentList,
  ImpactDashboard,
  SupportByNeighborhood,
} from "@/components/resgate/sections";
import { SignaturesOverTime } from "@/components/resgate/charts";
import { SupportMap } from "@/components/resgate/support-map";
import { mailMode } from "@/lib/mail";
import {
  DEFAULT_CAMPAIGN,
  DEFAULT_PROPOSAL,
  campaignStats,
  requireCampaignVisible,
  getSetting,
  hasNeighborhoodBoundaries,
  listApprovedSuggestions,
  listPublishedUpdates,
  signaturesByDay,
  signaturesByNeighborhood,
  listCommitments,
  listDocuments,
  listFrames,
  listIndicators,
  rescueCouncilors,
  listMural,
  neighborhoodSuggestions,
  rescueUrl,
} from "@/lib/resgate";

export const metadata: Metadata = {
  title: { absolute: RESCUE.ogTitle },
  description: RESCUE.ogDescription,
  alternates: { canonical: RESCUE.path },
  openGraph: {
    title: RESCUE.ogTitle,
    description: RESCUE.ogDescription,
    type: "website",
    url: RESCUE.path,
  },
  twitter: {
    card: "summary_large_image",
    title: RESCUE.ogTitle,
    description: RESCUE.ogDescription,
  },
};
export const dynamic = "force-dynamic";

/** Imagem ilustrativa (gerada, pessoas fictícias) usada enquanto o painel não tem foto autorizada. */
const RESCUE_HERO_FALLBACK = {
  src: "/resgate/hero-ilustrativa.webp",
  alt: "Imagem ilustrativa: dois socorristas uniformizados ao lado de uma ambulância",
  caption: "Imagem ilustrativa",
  portrait: "/resgate/perfil-ilustrativo.webp",
};

/** Ícone de cada etapa da linha do tempo (pelo slug); etapa nova sem ícone mostra o número. */
const STEP_ICON: Record<string, typeof Siren> = {
  interdicao: Siren,
  mobilizacao: Megaphone,
  "audiencia-publica": Users,
  elaboracao: FilePen,
  protocolo: Stamp,
  "analise-juridica": Scale,
  comissoes: FileSearch,
  votacao: Vote,
  "sancao-ou-veto": Gavel,
  regulamentacao: Settings,
  adequacao: ClipboardCheck,
  retomada: Ambulance,
};

const nf = new Intl.NumberFormat("pt-BR");

const STATUS_STYLE: Record<keyof typeof RESCUE_STEP_STATUS_LABEL, string> = {
  DONE: "bg-[#e7f5ee] text-[#0b6b45]",
  IN_PROGRESS: "bg-[#fdecee] text-[#8f0b21]",
  PENDING: "bg-muted text-muted-foreground",
  AWAITING_DEFINITION: "bg-background text-[#0a2a66] ring-1 ring-border dark:text-white",
};

const PROBLEMS = [
  "Segurança jurídica",
  "Continuidade dos atendimentos",
  "Integração com a rede de saúde",
  "Definição de responsabilidades",
  "Protocolos de atendimento",
  "Regulação médica oficial",
  "Fiscalização sanitária",
];

export default async function RescuePage() {
  const { preview } = await requireCampaignVisible();
  const [stats, frames, mural, neighborhoods, campaign, proposal, steps] = await Promise.all([
    campaignStats(),
    listFrames(),
    listMural(18),
    neighborhoodSuggestions(),
    getSetting("campaign", DEFAULT_CAMPAIGN),
    getSetting("proposal", DEFAULT_PROPOSAL),
    prisma.rescueTimelineStep.findMany({ orderBy: { sortOrder: "asc" } }),
  ]);
  const [councilors, commitments, indicators, docs, suggestions] = await Promise.all([
    rescueCouncilors(proposal.projectId),
    listCommitments(),
    listIndicators(),
    listDocuments({}, 6),
    listApprovedSuggestions(),
  ]);
  const publishedIndicators = indicators.filter((i) => i.published && i.value !== null && i.source);
  // Voluntários, atendimentos e ambulâncias já aparecem por grupo, com fonte.
  const missingIndicators = indicators
    .filter(
      (i) =>
        !publishedIndicators.includes(i) &&
        !["voluntarios", "atendimentos", "ambulancias"].includes(i.key),
    )
    .map((i) => i.label);
  const [byHood, byDay, hasMap, updates] = await Promise.all([
    signaturesByNeighborhood(),
    signaturesByDay(),
    hasNeighborhoodBoundaries(),
    listPublishedUpdates(5),
  ]);
  const url = rescueUrl();
  const qr = await QRCode.toString(url, {
    type: "svg",
    margin: 1,
    color: { dark: "#0a2a66", light: "#ffffff" },
  });
  const shareText = `${RESCUE.headline} ${RESCUE.subtitle}`;
  const wa = `https://wa.me/?text=${encodeURIComponent(`${shareText} ${url}`)}`;
  const hero = campaign.heroImageUrl
    ? {
        src: campaign.heroImageUrl,
        alt: campaign.heroImageAlt ?? "",
        caption: campaign.heroImageCredit
          ? `Foto: ${campaign.heroImageCredit}`
          : "Foto da campanha",
        portrait: campaign.heroImageUrl,
      }
    : RESCUE_HERO_FALLBACK;
  const groupLabel = (v: string | null) => RESCUE_GROUPS.find((g) => g.value === v)?.label;
  const groupLogos = (v: string | null) =>
    v === "ambos" ? RESCUE_INSTITUTIONS : RESCUE_INSTITUTIONS.filter((g) => g.value === v);

  return (
    <div className="rv">
      {preview && (
        <p
          role="status"
          className="bg-warning/15 px-4 py-2 text-center text-sm font-medium text-warning"
        >
          Campanha fora do ar: só a equipe vê esta página. Ligue em Painel → Resgate Voluntário →
          Configurações.
        </p>
      )}
      {/* ——— Primeira dobra ——— */}
      <section aria-labelledby="rv-title" className="relative overflow-hidden bg-background">
        <div aria-hidden="true" className="absolute inset-x-0 top-0 h-1 bg-[#c8102e]" />
        <div className="container-page grid grid-cols-1 items-center gap-10 pb-10 pt-10 sm:pt-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-14 lg:pb-16 lg:pt-16">
          <div className="min-w-0">
            <p className="flex items-center gap-3 text-sm font-semibold uppercase tracking-[0.14em] text-[#c8102e]">
              <span aria-hidden="true" className="h-0.5 w-8 bg-[#c8102e]" /> Gravataí pela Vida ·
              Resgate Voluntário
            </p>
            <h1
              id="rv-title"
              className="mt-5 text-balance text-[clamp(2.4rem,1.2rem+2.9vw,3.9rem)] font-semibold leading-[0.98] tracking-[-0.045em] text-[#0a2a66] dark:text-white"
            >
              <span className="block">Governos passam.</span>{" "}
              <span className="block">
                A necessidade de <span className="text-[#c8102e]">salvar vidas</span> permanece.
              </span>
            </h1>
            <p className="mt-6 max-w-xl text-pretty text-lg font-semibold leading-snug sm:text-xl">
              {RESCUE.headline}
            </p>
            <p className="mt-2 max-w-xl text-pretty text-lg leading-relaxed text-muted-foreground">
              {RESCUE.subtitle}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a
                href="#eu-apoio"
                className={cn(
                  buttonVariants({ size: "lg" }),
                  "bg-[#c8102e] text-white hover:bg-[#a50d26]",
                )}
              >
                <HeartHandshake aria-hidden="true" /> Eu apoio essa causa
              </a>
              <a href="#proposta" className={buttonVariants({ size: "lg", variant: "outline" })}>
                <FileText aria-hidden="true" /> Conhecer a proposta
              </a>
            </div>
            <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm font-medium">
              <a
                href="#linha-do-tempo"
                className="inline-flex items-center gap-1.5 text-[#0a2a66] underline-offset-4 hover:underline dark:text-white"
              >
                <CalendarClock className="size-4" aria-hidden="true" /> Acompanhar o Projeto de Lei
              </a>
              <a
                href="#compartilhar"
                className="inline-flex items-center gap-1.5 text-[#0a2a66] underline-offset-4 hover:underline dark:text-white"
              >
                <Share2 className="size-4" aria-hidden="true" /> Compartilhar campanha
              </a>
            </div>
            <div className="mt-10 border-t border-border pt-6">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                Gravataí360 apoia
              </p>
              <ul className="mt-4 flex flex-wrap items-center gap-x-8 gap-y-4">
                {RESCUE_INSTITUTIONS.map((g) => (
                  <li key={g.value} className="flex items-center gap-3">
                    <span className="grid size-12 shrink-0 place-items-center">
                      {/* eslint-disable-next-line @next/next/no-img-element -- logo estático pequeno */}
                      <img
                        src={g.logo}
                        alt=""
                        width={48}
                        height={48}
                        className="size-full object-contain"
                      />
                    </span>
                    <span className="leading-tight">
                      <span className="block font-semibold">{g.name}</span>
                      {g.value === "cvsr-rs" && (
                        <span className="block text-xs text-muted-foreground">{g.full}</span>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <figure className="relative min-w-0">
            <div className="relative aspect-[4/3] overflow-hidden rounded-[1.75rem] bg-muted">
              {/* eslint-disable-next-line @next/next/no-img-element -- foto da campanha servida pelo próprio site */}
              <img
                src={hero.src}
                alt={hero.alt}
                width={1600}
                height={1200}
                fetchPriority="high"
                className="size-full object-cover"
              />
              <figcaption className="absolute bottom-3 right-3 rounded-full bg-black/55 px-3 py-1 text-xs font-medium italic text-white">
                {hero.caption}
              </figcaption>
            </div>
          </figure>
        </div>

        {/* Números da campanha (só contagens reais do banco). */}
        <div className="container-page pb-12 sm:pb-16">
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-[1.5rem] border border-border bg-border lg:grid-cols-4">
            <div className="col-span-2 bg-background p-5 sm:p-6 lg:col-span-1">
              <dt className="text-sm text-muted-foreground">Situação da proposta</dt>
              <dd className="mt-2 text-xl font-semibold leading-snug">
                {proposal.statusText ??
                  (stats.current ? stats.current.title : "Aguardando definição")}
              </dd>
              <dd className="mt-1 text-xs text-muted-foreground">
                {stats.stepsDone} de {stats.steps} etapas concluídas ·{" "}
                <a href="#linha-do-tempo" className="underline underline-offset-2">
                  ver linha do tempo
                </a>
              </dd>
            </div>
            {[
              {
                label: "Assinaturas confirmadas",
                value: nf.format(stats.signatures),
                hint: "Confirmadas por e-mail",
                count: stats.signatures,
              },
              {
                label: "Apoiadores com foto",
                value: nf.format(stats.devices),
                hint: "Aparelhos que criaram a imagem",
                count: stats.devices,
              },
              {
                label: "Bairros participantes",
                value: nf.format(stats.neighborhoods),
                hint: "Com assinatura confirmada",
                count: stats.neighborhoods,
                wide: true,
              },
            ].map((s) => (
              <div
                key={s.label}
                className={cn(
                  "bg-background p-5 sm:p-6",
                  "wide" in s && "col-span-2 lg:col-span-1",
                )}
              >
                <dt className="text-sm text-muted-foreground">{s.label}</dt>
                <dd
                  className="figure mt-2 text-3xl text-[#0a2a66] sm:text-4xl dark:text-white"
                  data-count={s.count}
                >
                  {s.value}
                </dd>
                <dd className="mt-1 text-xs text-muted-foreground">{s.hint}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* ——— Moldura e sobre a campanha ——— */}
      <section aria-label="Mostre seu apoio" className="container-page pb-4">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="flex flex-col items-center gap-6 rounded-[1.75rem] border border-border p-6 sm:flex-row sm:p-8">
            <div className="relative size-40 shrink-0 sm:size-44" aria-hidden="true">
              <svg viewBox="0 0 200 200" className="absolute inset-0 size-full">
                <defs>
                  <path id="rv-ring" d="M100,100 m-80,0 a80,80 0 1,1 160,0 a80,80 0 1,1 -160,0" />
                </defs>
                <circle cx="100" cy="100" r="96" fill="#c8102e" />
                <text
                  fill="#fff"
                  fontSize="17"
                  fontWeight="800"
                  letterSpacing="2"
                  fontFamily="inherit"
                >
                  <textPath href="#rv-ring" startOffset="2%">
                    EU APOIO · RESGATE VOLUNTÁRIO ·
                  </textPath>
                </text>
              </svg>
              {/* eslint-disable-next-line @next/next/no-img-element -- recorte da mesma foto da primeira dobra */}
              <img
                src={hero.portrait}
                alt=""
                className="absolute inset-[13%] size-[74%] rounded-full object-cover"
              />
            </div>
            <div className="text-center sm:text-left">
              <h2 className="text-2xl font-semibold tracking-tight">Mostre seu apoio</h2>
              <p className="mt-2 text-muted-foreground">
                Crie uma foto de perfil com a moldura da campanha. A foto fica no seu aparelho: nada
                é enviado.
              </p>
              <a href="#eu-apoio" className={cn(buttonVariants({ variant: "outline" }), "mt-5")}>
                <ImagePlus aria-hidden="true" /> Criar minha moldura
              </a>
            </div>
          </div>
          <div className="flex flex-col justify-center rounded-[1.75rem] bg-[#0a2a66] p-6 text-white sm:p-8">
            <h2 className="text-2xl font-semibold tracking-tight">Sobre a campanha</h2>
            <p className="mt-3 leading-relaxed text-white/85">
              A campanha Gravataí pela Vida pede uma política pública municipal que integre os
              grupos de resgate voluntário à rede de urgência e emergência, com regras claras,
              regulação médica, fiscalização e segurança para a população.
            </p>
            <p className="mt-5 border-l-2 border-[#ff8a98] pl-4 font-medium">{RESCUE.headline}</p>
          </div>
        </div>
      </section>

      {/* ——— Quem são os grupos ——— */}
      <section
        id="grupos"
        aria-labelledby="rv-grupos"
        className="container-page scroll-mt-20 pt-16 sm:pt-24"
      >
        <SectionHead
          id="rv-grupos"
          label="Os grupos"
          title="Quem faz o resgate voluntário em Gravataí"
          description="Dois grupos de socorristas voluntários atendiam a cidade até as interdições de novembro de 2026."
        />
        <div className="mt-10 grid grid-cols-1 gap-4 lg:grid-cols-2">
          {RESCUE_INSTITUTIONS.map((g) => (
            <article
              key={g.value}
              className="flex flex-col rounded-[1.75rem] border border-border p-6 sm:p-8"
            >
              <div className="flex items-center gap-4">
                {/* eslint-disable-next-line @next/next/no-img-element -- logo estático pequeno */}
                <img
                  src={g.logo}
                  alt=""
                  width={64}
                  height={64}
                  className="size-16 shrink-0 object-contain"
                />
                <div className="min-w-0">
                  <h3 className="text-xl font-semibold tracking-tight">{g.name}</h3>
                  <p className="text-sm text-muted-foreground">{g.full}</p>
                </div>
              </div>
              <div className="mt-6 overflow-hidden rounded-2xl border border-border bg-muted">
                <iframe
                  src={`https://www.instagram.com/p/${g.post}/embed/`}
                  title={`Post do ${g.name} no Instagram`}
                  loading="lazy"
                  referrerPolicy="strict-origin-when-cross-origin"
                  sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
                  className="block h-[34rem] w-full sm:h-[38rem]"
                />
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                Post público do próprio grupo, exibido pelo Instagram.
              </p>
              <ul className="mt-6 space-y-3">
                {g.facts.map((f) => (
                  <li key={f} className="flex gap-3 leading-relaxed">
                    <span
                      aria-hidden="true"
                      className="mt-2.5 size-1.5 shrink-0 rounded-full bg-[#c8102e]"
                    />
                    {f}
                  </li>
                ))}
              </ul>
              <div className="mt-auto pt-6">
                <div className="flex flex-wrap gap-2">
                  {g.links.map((l) => (
                    <a
                      key={l.url}
                      href={l.url}
                      rel="noopener"
                      target="_blank"
                      className={buttonVariants({ variant: "outline", size: "sm" })}
                    >
                      <ExternalLink aria-hidden="true" /> {l.label}
                    </a>
                  ))}
                </div>
                <p className="mt-4 text-xs text-muted-foreground">
                  Fonte:{" "}
                  <a href={g.source.url} rel="noopener" className="underline underline-offset-2">
                    {g.source.label}
                  </a>
                </p>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* ——— Linha do tempo ——— */}
      <section
        id="linha-do-tempo"
        aria-labelledby="rv-tempo"
        className="mt-12 scroll-mt-20 bg-muted sm:mt-16 py-16 sm:py-24"
      >
        <div className="container-page">
          <SectionHead
            id="rv-tempo"
            label="Linha do tempo"
            title="O caminho até a regularização"
            description="Cada etapa só muda de situação com data e fonte. Etapas sem informação conferida aparecem como aguardando definição."
          />
          <ol className="mt-10 grid grid-cols-1 gap-x-10 lg:grid-cols-2" data-stagger>
            {steps.map((s) => (
              <li
                key={s.id}
                id={`etapa-${s.slug}`}
                className="flex scroll-mt-24 gap-4 border-b border-border py-5"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "grid size-11 shrink-0 place-items-center rounded-full text-sm font-semibold",
                    s.status === "DONE"
                      ? "bg-[#0a2a66] text-white"
                      : s.status === "IN_PROGRESS"
                        ? "bg-[#c8102e] text-white"
                        : "bg-surface text-muted-foreground ring-1 ring-border",
                  )}
                >
                  {(() => {
                    const Icon = STEP_ICON[s.slug];
                    return Icon ? <Icon className="size-[18px]" /> : s.sortOrder;
                  })()}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold">
                      <span className="mr-1.5 text-xs font-medium text-muted-foreground">
                        {String(s.sortOrder).padStart(2, "0")}
                      </span>
                      {s.title}
                    </h3>
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-0.5 text-xs font-medium",
                        STATUS_STYLE[s.status],
                      )}
                    >
                      {RESCUE_STEP_STATUS_LABEL[s.status]}
                    </span>
                  </div>
                  {s.description && (
                    <p className="mt-1 text-sm text-muted-foreground">{s.description}</p>
                  )}
                  <p className="mt-2 text-xs text-muted-foreground">
                    {s.date ? formatDay(s.date) : (s.dateNote ?? "Data não informada")}
                    {s.sourceUrl && (
                      <>
                        {" · "}
                        <a
                          href={s.sourceUrl}
                          rel="noopener"
                          className="underline underline-offset-2"
                        >
                          {s.sourceLabel ?? "Fonte"}
                        </a>
                      </>
                    )}
                    {s.documentUrl && (
                      <>
                        {" · "}
                        <a
                          href={s.documentUrl}
                          rel="noopener"
                          className="underline underline-offset-2"
                        >
                          {s.documentLabel ?? "Documento"}
                        </a>
                      </>
                    )}
                    {" · "}atualizado em {formatDate(s.updatedAt, { dateStyle: "short" })}
                  </p>
                </div>
              </li>
            ))}
          </ol>
          {updates.length > 0 && (
            <div className="mt-12">
              <h3 className="section-title">Últimas novidades conferidas</h3>
              <ul className="mt-4 divide-y divide-border border-y border-border">
                {updates.map((u) => (
                  <li key={u.id} className="py-4">
                    <p className="font-medium">{u.title}</p>
                    <p className="mt-1 text-sm text-muted-foreground">{u.summary}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {formatDate(u.detectedAt, { dateStyle: "short" })} ·{" "}
                      <a href={u.sourceUrl} rel="noopener" className="underline underline-offset-2">
                        {u.sourceLabel}
                      </a>
                      {u.documentUrl && (
                        <>
                          {" · "}
                          <a
                            href={u.documentUrl}
                            rel="noopener"
                            className="underline underline-offset-2"
                          >
                            documento
                          </a>
                        </>
                      )}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>

      {/* ——— Eu apoio: molduras ——— */}
      <section
        id="eu-apoio"
        aria-labelledby="rv-apoio"
        className="container-page scroll-mt-20 py-16 sm:py-24"
      >
        <SectionHead
          id="rv-apoio"
          label="Eu apoio"
          title="Crie sua foto de apoio"
          description="Escolha uma foto, ajuste e baixe com a moldura da campanha. Serve para perfil, feed e stories."
        />
        <div className="mt-10">
          <FrameStudio frames={frames.map((f) => ({ ...f, tagline: f.tagline }))} shareUrl={url} />
        </div>
      </section>

      {/* ——— Abaixo-assinado ——— */}
      <section
        id="assinar"
        aria-labelledby="rv-assinar"
        className="scroll-mt-20 bg-muted py-16 sm:py-24"
      >
        <div className="container-page grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-16">
          <div>
            <p className="pill">Manifestação popular</p>
            <h2 id="rv-assinar" className="display-2 mt-4 text-balance">
              {RESCUE.petitionTitle}
            </h2>
            <blockquote className="mt-6 border-l-4 border-[#c8102e] pl-5 text-lg leading-relaxed">
              {RESCUE.petitionText}
            </blockquote>
            <p className="figure mt-8 text-5xl" data-count={stats.signatures}>
              {nf.format(stats.signatures)}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              assinaturas confirmadas por e-mail
              {stats.lastSignatureAt && ` · última em ${formatDate(stats.lastSignatureAt)}`}
            </p>
            <p className="mt-6 flex gap-2 text-sm text-muted-foreground">
              <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {RESCUE.petitionNotice}
            </p>
          </div>
          <div className="rounded-[1.75rem] bg-surface p-6 sm:p-8">
            <PetitionForm
              neighborhoods={neighborhoods}
              open={campaign.petitionOpen}
              mailReady={mailMode() !== "desligado"}
            />
          </div>
        </div>
      </section>

      {/* ——— Apoio por bairro ——— */}
      <section
        id="apoio-por-bairro"
        aria-labelledby="rv-bairros"
        className="container-page scroll-mt-20 py-16 sm:py-24"
      >
        <SectionHead
          id="rv-bairros"
          label="Apoio por bairro"
          title="Gravataí inteira pedindo a mesma coisa"
          description="Totais agregados de assinaturas confirmadas por bairro. Nunca mostramos endereço nem ponto no mapa, e bairros com menos de 3 assinaturas aparecem sem número."
        />
        <div className="mt-10 grid grid-cols-1 gap-12 lg:grid-cols-2">
          <div className="min-w-0">
            {hasMap ? <SupportMap /> : <SupportByNeighborhood rows={byHood} />}
            {hasMap && (
              <div className="mt-8">
                <SupportByNeighborhood rows={byHood} />
              </div>
            )}
          </div>
          <div className="min-w-0">
            <SignaturesOverTime rows={dailyCumulative(byDay)} />
          </div>
        </div>
        {!hasMap && (
          <p className="mt-8 text-xs text-muted-foreground">
            O mapa colorido aparece quando os contornos oficiais dos bairros forem carregados no
            portal.
          </p>
        )}
      </section>

      {/* ——— A proposta ——— */}
      <section
        id="proposta"
        aria-labelledby="rv-proposta"
        className="container-page scroll-mt-20 py-16 sm:py-24"
      >
        <SectionHead
          id="rv-proposta"
          label="Projeto de Lei"
          title="SCAPH-Voluntário, em linguagem simples"
          description="Serviço Complementar de Atendimento Pré-Hospitalar Móvel Voluntário."
        />
        <div className="mt-10 grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div data-reveal className="rounded-[1.5rem] border border-border p-6 sm:p-7">
            <span className="grid size-11 place-items-center rounded-xl bg-[#c8102e]/10 text-[#c8102e]">
              <Ambulance className="size-5" aria-hidden="true" />
            </span>
            <h3 className="mt-5 text-xl font-semibold">O que é?</h3>
            <p className="mt-3 leading-relaxed text-muted-foreground">
              Um modelo de integração dos grupos de socorristas voluntários à rede municipal de
              urgência e emergência.
            </p>
          </div>
          <div data-reveal className="rounded-[1.5rem] border border-border p-6 sm:p-7">
            <span className="grid size-11 place-items-center rounded-xl bg-[#c8102e]/10 text-[#c8102e]">
              <Target className="size-5" aria-hidden="true" />
            </span>
            <h3 className="mt-5 text-xl font-semibold">O que pretende resolver?</h3>
            <ul className="mt-3 space-y-2">
              {PROBLEMS.map((p) => (
                <li key={p} className="flex gap-2">
                  <span
                    aria-hidden="true"
                    className="mt-2 size-1.5 shrink-0 rounded-full bg-[#c8102e]"
                  />
                  {p}
                </li>
              ))}
            </ul>
          </div>
          <div data-reveal className="rounded-[1.5rem] border border-border p-6 sm:p-7">
            <span className="grid size-11 place-items-center rounded-xl bg-[#c8102e]/10 text-[#c8102e]">
              <Wallet className="size-5" aria-hidden="true" />
            </span>
            <h3 className="mt-5 text-xl font-semibold">Qual o custo?</h3>
            <p className="mt-3 leading-relaxed text-muted-foreground">{proposal.costText}</p>
          </div>
        </div>
        <dl className="fact-row mt-12">
          <div>
            <dt className="text-sm text-muted-foreground">Número do protocolo</dt>
            <dd className="mt-1 font-semibold">
              {proposal.protocolNumber ?? "Aguardando protocolo"}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">Texto integral</dt>
            <dd className="mt-1 font-semibold">
              {proposal.fullTextUrl ? (
                <a
                  href={proposal.fullTextUrl}
                  className="underline underline-offset-2"
                  rel="noopener"
                >
                  Abrir documento
                </a>
              ) : (
                "Aguardando publicação"
              )}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">Tramitação oficial</dt>
            <dd className="mt-1 font-semibold">
              {proposal.officialUrl ? (
                <a
                  href={proposal.officialUrl}
                  className="underline underline-offset-2"
                  rel="noopener"
                >
                  Câmara Municipal
                </a>
              ) : (
                "Disponível após o protocolo"
              )}
            </dd>
          </div>
        </dl>
      </section>

      {/* ——— Vereadores ——— */}
      <section
        id="vereadores"
        aria-labelledby="rv-vereadores"
        className="container-page scroll-mt-20 py-16 sm:py-24"
      >
        <SectionHead
          id="rv-vereadores"
          label="Painel dos vereadores"
          title="Quem se posicionou e como votou"
          description="Posicionamento público documentado e voto registrado na Câmara aparecem separados. Não ter manifestação localizada não significa ser contra."
        />
        <div className="mt-10">
          <CouncilorsPanel councilors={councilors} hasProject={Boolean(proposal.projectId)} />
        </div>
      </section>

      {/* ——— Radar de compromissos ——— */}
      <section
        id="compromissos"
        aria-labelledby="rv-compromissos"
        className="scroll-mt-20 bg-muted py-16 sm:py-24"
      >
        <div className="container-page">
          <SectionHead
            id="rv-compromissos"
            label="Radar de compromissos"
            title="O que foi prometido, por quem e quando"
            description="Acompanhamos fatos e documentos, sem ataques pessoais. Cada compromisso tem fonte e data."
          />
          <div className="mt-10">
            <CommitmentsRadar items={commitments} />
          </div>
        </div>
      </section>

      {/* ——— Impacto social ——— */}
      <section
        id="impacto"
        aria-labelledby="rv-impacto"
        className="container-page scroll-mt-20 py-16 sm:py-24"
      >
        <SectionHead
          id="rv-impacto"
          label="Impacto social"
          title="O que o resgate voluntário representa"
          description="Números publicados pela imprensa, com a fonte e a data de cada um. Números de datas diferentes não são somados nem projetados."
        />
        <div className="mt-10 grid grid-cols-1 gap-12 lg:grid-cols-2">
          {RESCUE_IMPACT.groups.map((ig) => {
            const g = RESCUE_INSTITUTIONS.find((x) => x.value === ig.group)!;
            return (
              <article key={ig.group} aria-labelledby={`impacto-${ig.group}`}>
                <div className="flex items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element -- logo estático pequeno */}
                  <img
                    src={g.logo}
                    alt=""
                    width={44}
                    height={44}
                    className="size-11 object-contain"
                  />
                  <h3 id={`impacto-${ig.group}`} className="text-lg font-semibold">
                    {g.name}
                  </h3>
                </div>
                <dl className="mt-4 divide-y divide-border border-y border-border">
                  {ig.items.map((it) => (
                    <div
                      key={it.label}
                      className="grid grid-cols-1 gap-x-6 py-4 sm:grid-cols-[11rem_minmax(0,1fr)]"
                    >
                      <dt className="figure text-3xl leading-tight text-[#0a2a66]">{it.figure}</dt>
                      <dd>
                        <p className="font-medium">{it.label}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          Fonte:{" "}
                          <a href={it.source.url} rel="noopener" className="underline">
                            {it.source.label}
                          </a>
                        </p>
                      </dd>
                    </div>
                  ))}
                </dl>
              </article>
            );
          })}
        </div>
        <div className="mt-12 rounded-[1.75rem] bg-[#0a2a66] p-6 text-white sm:p-10">
          <h3 className="label-mono text-white/75">Os dois grupos, juntos</h3>
          <dl className="mt-4 flex flex-wrap gap-x-12 gap-y-4">
            {RESCUE_IMPACT.together.figures.map((f) => (
              <div key={f.label}>
                <dt className="sr-only">{f.label}</dt>
                <dd className="figure text-4xl sm:text-5xl">{f.figure}</dd>
                <dd className="mt-1 text-white/85">{f.label}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-5 max-w-2xl text-sm text-white/85">
            {RESCUE_IMPACT.together.text} Fonte:{" "}
            <a href={RESCUE_IMPACT.together.source.url} rel="noopener" className="underline">
              {RESCUE_IMPACT.together.source.label}
            </a>
            .
          </p>
        </div>
        {publishedIndicators.length > 0 && (
          <div className="mt-12">
            <ImpactDashboard items={publishedIndicators} />
          </div>
        )}
        {missingIndicators.length > 0 && (
          <p className="mt-8 text-sm text-muted-foreground">
            Ainda sem dado com fonte: {missingIndicators.join(", ").toLowerCase()}. Esses números
            entram aqui quando forem publicados por uma fonte que possamos citar.
          </p>
        )}
      </section>

      {/* ——— Como podemos resolver ——— */}
      <section
        id="solucoes"
        aria-labelledby="rv-solucoes"
        className="scroll-mt-20 bg-muted py-16 sm:py-24"
      >
        <div className="container-page">
          <SectionHead
            id="rv-solucoes"
            label="Central de soluções"
            title="Como podemos resolver?"
            description="Os pontos necessários para uma solução definitiva, que não dependa de quem está no governo."
          />
          <ol
            className="mt-10 grid grid-cols-1 gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-4"
            data-stagger
          >
            {RESCUE_PILLARS.map((p, i) => (
              <li key={p.slug} className="border-t-2 border-[#0a2a66] pt-4">
                <span className="label-mono text-muted-foreground">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <h3 className="mt-1 font-semibold">{p.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{p.text}</p>
              </li>
            ))}
          </ol>
          <div className="mt-14 grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
            <div>
              <h3 className="text-xl font-semibold">Sugestões recebidas</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Publicadas depois de análise da equipe.
              </p>
              <div className="mt-6">
                {suggestions.length > 0 ? (
                  <ApprovedSuggestions items={suggestions} />
                ) : (
                  <p className="text-muted-foreground">Ainda não há sugestões publicadas.</p>
                )}
              </div>
            </div>
            <div className="rounded-[1.75rem] bg-surface p-6 sm:p-8">
              <h3 className="text-lg font-semibold">Envie sua sugestão</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Especialistas, moradores e organizações são bem-vindos.
              </p>
              <div className="mt-5">
                <SuggestionForm />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ——— Documentos ——— */}
      <section
        id="documentos"
        aria-labelledby="rv-documentos"
        className="scroll-mt-20 py-16 sm:py-24"
      >
        <div className="container-page">
          <div className="flex flex-col gap-6 rounded-[1.75rem] bg-[#0a2a66] p-6 text-white sm:p-10 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex gap-5">
              <FileText className="mt-1 size-9 shrink-0 text-white/80" aria-hidden="true" />
              <div className="border-l-2 border-[#c8102e] pl-5">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-white/70">
                  Relatórios e documentos
                </p>
                <h2
                  id="rv-documentos"
                  className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl"
                >
                  Documentos e posicionamentos oficiais
                </h2>
                <p className="mt-2 max-w-2xl text-white/80">
                  Projetos de lei, atas, decisões, pareceres, notas oficiais e relatórios, sempre
                  com a fonte original.
                </p>
              </div>
            </div>
            <Link
              href="/resgate-voluntario/documentos"
              className={cn(
                buttonVariants({ size: "lg", variant: "outline" }),
                "shrink-0 border-white/50 bg-transparent text-white hover:bg-white/10",
              )}
            >
              <ExternalLink aria-hidden="true" /> Acessar documentos
            </Link>
          </div>
          <div className="mt-10">
            <DocumentList docs={docs} />
          </div>
          <Link
            href="/resgate-voluntario/relatorio"
            className={cn(buttonVariants({ variant: "outline" }), "mt-6")}
          >
            Relatório da campanha em PDF
          </Link>
        </div>
      </section>

      {/* ——— Mural ——— */}
      <section
        id="mural"
        aria-labelledby="rv-mural"
        className="scroll-mt-20 bg-muted py-16 sm:py-24"
      >
        <div className="container-page">
          <SectionHead
            id="rv-mural"
            label="Mural de apoio"
            title="Mensagens de quem apoia"
            description={
              stats.messages > 0
                ? `${nf.format(stats.messages)} recado(s) publicado(s). Todos passam por moderação antes de aparecer.`
                : "Todos os recados passam por moderação antes de aparecer."
            }
          />
          <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <div>
              {mural.length === 0 ? (
                <p className="rounded-[1.5rem] bg-surface p-6 text-muted-foreground">
                  Ainda não há recados publicados. Deixe o primeiro!
                </p>
              ) : (
                <ul className="columns-1 gap-4 sm:columns-2 [&>li]:mb-4" data-stagger>
                  {mural.map((m) => (
                    <li
                      key={`${m.kind}-${m.id}`}
                      className="break-inside-avoid overflow-hidden rounded-[1.25rem] bg-surface"
                    >
                      {m.photoUrl && (
                        // eslint-disable-next-line @next/next/no-img-element -- foto moderada servida pelo próprio site
                        <img
                          src={m.photoUrl}
                          alt={`Foto de apoio${m.name ? ` de ${m.name}` : ""}`}
                          loading="lazy"
                          className="aspect-square w-full object-cover"
                        />
                      )}
                      <div className="p-5">
                        {m.message && <p className="text-pretty leading-relaxed">“{m.message}”</p>}
                        <p className="mt-3 text-sm font-medium">
                          {m.name ?? "Apoiador(a)"}
                          {m.neighborhood && (
                            <span className="font-normal text-muted-foreground">
                              {" "}
                              · {m.neighborhood}
                            </span>
                          )}
                        </p>
                        {m.kind !== "assinatura" && groupLogos(m.supportFor).length > 0 && (
                          <span className="mt-3 flex gap-1.5" aria-hidden="true">
                            {groupLogos(m.supportFor).map((g) => (
                              <span key={g.value} className="grid size-8 place-items-center">
                                {/* eslint-disable-next-line @next/next/no-img-element -- logo estático pequeno */}
                                <img
                                  src={g.logo}
                                  alt=""
                                  width={32}
                                  height={32}
                                  className="size-full object-contain"
                                />
                              </span>
                            ))}
                          </span>
                        )}
                        <p className="mt-2 text-xs text-muted-foreground">
                          {m.kind === "assinatura"
                            ? "Assinou o abaixo-assinado"
                            : `Apoio para ${m.supportFor === "ambos" ? "todos os grupos de resgate voluntário" : (groupLabel(m.supportFor) ?? "o resgate voluntário")}`}
                          {" · "}
                          {formatDate(m.createdAt, { dateStyle: "short" })}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="lg:sticky lg:top-24 lg:self-start">
              <div className="rounded-[1.75rem] bg-surface p-6 sm:p-8">
                <h3 className="flex items-center gap-2 text-lg font-semibold">
                  <PenLine className="size-5" aria-hidden="true" /> Deixe seu recado
                </h3>
                <div className="mt-5">
                  <MuralForm />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ——— Compartilhar ——— */}
      <section
        id="compartilhar"
        aria-labelledby="rv-share"
        className="container-page scroll-mt-20 py-16 sm:py-24"
      >
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-[minmax(0,1fr)_auto]">
          <div>
            <SectionHead
              id="rv-share"
              label="Compartilhar"
              title="Leve a campanha para mais gente"
              description="Quanto mais gente acompanha, mais difícil é o assunto ser esquecido."
            />
            <div className="mt-8 flex flex-wrap gap-3">
              <a
                href={wa}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(
                  buttonVariants({ size: "lg" }),
                  "bg-[#c8102e] text-white hover:bg-[#a50d26]",
                )}
              >
                <Megaphone aria-hidden="true" /> Enviar no WhatsApp
              </a>
              <ShareButton url={url} title={RESCUE.ogTitle} text={shareText} />
            </div>
            {campaign.partnerUrl && (
              <p className="mt-6 text-sm text-muted-foreground">
                Também participe da{" "}
                <a
                  href={campaign.partnerUrl}
                  rel="noopener"
                  className="underline underline-offset-2"
                >
                  {campaign.partnerLabel ?? "campanha parceira"}
                </a>
                . As participações de lá não são somadas aqui, para não contar a mesma pessoa duas
                vezes.
              </p>
            )}
          </div>
          <figure className="mx-auto w-48 text-center">
            <div
              className="rounded-2xl bg-white p-3 ring-1 ring-border"
              role="img"
              aria-label={`QR Code para ${url}`}
              // SVG gerado no servidor pela biblioteca qrcode a partir do endereço do próprio site.
              dangerouslySetInnerHTML={{ __html: qr }}
            />
            <figcaption className="mt-2 text-xs text-muted-foreground">
              QR Code da campanha para cartazes e eventos
            </figcaption>
          </figure>
        </div>
      </section>

      {/* ——— Mensagem final ——— */}
      <section aria-label="Mensagem da campanha" className="bg-[#c8102e] text-white">
        <div className="container-page py-14 sm:py-20">
          <p className="display-2 max-w-4xl text-balance uppercase">{RESCUE.motto}</p>
          <div className="mt-8 flex flex-wrap items-center gap-x-8 gap-y-3 text-sm text-white/85">
            <span className="inline-flex items-center gap-2 font-semibold text-white">
              <Phone className="size-4" aria-hidden="true" /> {RESCUE.emergency}
            </span>
            <Link
              href="/sobre"
              className="inline-flex items-center gap-1 underline underline-offset-2"
            >
              Gravataí360 é independente e apartidário{" "}
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
