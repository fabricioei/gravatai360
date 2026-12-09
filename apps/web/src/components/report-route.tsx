import { Building2, ExternalLink, ShieldCheck, Users } from "lucide-react";

export interface AgencyInfo {
  name: string;
  acronym: string | null;
  channels: string | null;
  url: string | null;
  sourceUrl: string;
  /** AAAA-MM-DD */
  checkedAt: string;
}

function br(date: string) {
  const [y, m, d] = date.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}

/**
 * "Para onde vai": o caminho da ocorrência até quem resolve. O órgão só aparece quando a equipe o
 * cadastrou com fonte oficial; sem isso, o texto diz que a equipe identifica o setor da Prefeitura.
 */
export function ReportRoute({
  agency,
  heading = "Para onde vai",
  headingLevel = 3,
}: {
  agency: AgencyInfo | null;
  heading?: string;
  headingLevel?: 2 | 3;
}) {
  const H = headingLevel === 2 ? "h2" : "h3";
  const who = agency
    ? `${agency.name}${agency.acronym ? ` (${agency.acronym})` : ""}`
    : "setor responsável da Prefeitura";
  const steps = [
    {
      Icon: ShieldCheck,
      text: "A equipe do Gravataí360 confere se não há dados pessoais, rostos ou placas e publica.",
    },
    {
      Icon: Building2,
      text: agency
        ? `Encaminha para ${who}, pelo canal oficial, e registra o protocolo de lá.`
        : "Identifica o setor responsável da Prefeitura e encaminha pelo canal oficial, registrando o protocolo de lá.",
    },
    {
      Icon: Users,
      text: "Você, os vizinhos e os vereadores acompanham cada resposta pela página pública da ocorrência.",
    },
  ];
  return (
    <div className="space-y-4 rounded-[1.375rem] border border-border bg-surface p-5">
      <H className="font-semibold">{heading}</H>
      {agency && (
        <p className="text-sm">
          <span className="text-muted-foreground">Quem resolve: </span>
          <span className="font-semibold">{who}</span>
        </p>
      )}
      <ol className="space-y-3">
        {steps.map(({ Icon, text }, i) => (
          <li key={i} className="flex gap-3 text-sm leading-relaxed">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-muted">
              <Icon className="size-4" aria-hidden="true" />
            </span>
            <span className="pt-1">{text}</span>
          </li>
        ))}
      </ol>
      {agency && (agency.channels || agency.url) && (
        <div className="space-y-1 border-t border-border pt-3 text-sm">
          {agency.channels && (
            <p className="whitespace-pre-line">
              <span className="text-muted-foreground">Canal oficial do órgão: </span>
              {agency.channels}
            </p>
          )}
          {agency.url && (
            <a
              href={agency.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 items-center gap-1.5 font-medium underline underline-offset-2"
            >
              Página oficial <ExternalLink className="size-4" aria-hidden="true" />
            </a>
          )}
        </div>
      )}
      {agency && (
        <p className="text-xs text-muted-foreground">
          Dados do órgão conferidos em {br(agency.checkedAt)} na{" "}
          <a
            href={agency.sourceUrl}
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-2"
          >
            fonte oficial
          </a>
          .
        </p>
      )}
    </div>
  );
}

/** Separa "Rótulo: valor" de uma linha dos canais oficiais (texto livre, como está na fonte). */
function splitChannel(line: string) {
  const i = line.indexOf(": ");
  if (i <= 0 || i > 60) return { label: null, value: line };
  return { label: line.slice(0, i), value: line.slice(i + 2) };
}

/**
 * "Quem resolve" na página pública da ocorrência (padrão Luz sem excessos: só fios, sem ícones em
 * círculos). Mostra o órgão em destaque, os canais oficiais linha a linha e, por último, como a
 * ocorrência chega até ele.
 */
export function ReportAgency({ agency }: { agency: AgencyInfo | null }) {
  const who = agency
    ? `${agency.name}${agency.acronym ? ` (${agency.acronym})` : ""}`
    : "setor responsável da Prefeitura";
  const channels = (agency?.channels ?? "")
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map(splitChannel);
  const steps = [
    "A equipe do Gravataí360 confere se não há dados pessoais, rostos ou placas e publica.",
    agency
      ? `Encaminha para ${who}, pelo canal oficial, e registra o protocolo de lá.`
      : "Identifica o setor responsável da Prefeitura e encaminha pelo canal oficial, registrando o protocolo de lá.",
    "Você, os vizinhos e os vereadores acompanham cada resposta nesta página.",
  ];
  return (
    <section aria-labelledby="quem-resolve" className="space-y-6">
      <div className="space-y-2">
        <h2 id="quem-resolve" className="text-2xl font-semibold tracking-[-0.03em]">
          Quem resolve
        </h2>
        {agency ? (
          <p className="text-lg font-medium leading-snug">
            <span className="sr-only">Quem resolve: </span>
            {who}
          </p>
        ) : (
          <p className="text-muted-foreground">
            Ainda sem órgão cadastrado para esta categoria. A equipe identifica o setor da
            Prefeitura antes de encaminhar.
          </p>
        )}
      </div>

      {channels.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-sm font-medium text-muted-foreground">Canais oficiais do órgão</h3>
          <ul className="border-t border-border text-sm">
            {channels.map((c, i) => (
              <li key={i} className="border-b border-border py-3 [overflow-wrap:anywhere]">
                {c.label && <span className="block text-muted-foreground">{c.label}</span>}
                <span className="tabular-nums">{c.value}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {agency?.url && (
        <a
          href={agency.url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium underline underline-offset-4"
        >
          Página oficial do órgão <ExternalLink className="size-4" aria-hidden="true" />
        </a>
      )}

      <div className="space-y-3">
        <h3 className="text-sm font-medium text-muted-foreground">Como a ocorrência chega lá</h3>
        <ol className="space-y-3 text-sm leading-relaxed">
          {steps.map((text, i) => (
            <li key={i} className="grid grid-cols-[1.25rem_minmax(0,1fr)] gap-2">
              <span className="text-muted-foreground tabular-nums">{i + 1}.</span>
              <span>{text}</span>
            </li>
          ))}
        </ol>
      </div>

      {agency && (
        <p className="text-xs text-muted-foreground">
          Dados do órgão conferidos em {br(agency.checkedAt)} na{" "}
          <a
            href={agency.sourceUrl}
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-2"
          >
            fonte oficial
          </a>
          .
        </p>
      )}
    </section>
  );
}

/** Converte o órgão do banco para o formato do componente (datas viram texto). */
export function toAgencyInfo(
  a: {
    name: string;
    acronym: string | null;
    channels: string | null;
    url: string | null;
    sourceUrl: string;
    checkedAt: Date;
    active: boolean;
  } | null,
): AgencyInfo | null {
  if (!a || !a.active) return null;
  return {
    name: a.name,
    acronym: a.acronym,
    channels: a.channels,
    url: a.url,
    sourceUrl: a.sourceUrl,
    checkedAt: a.checkedAt.toISOString().slice(0, 10),
  };
}
