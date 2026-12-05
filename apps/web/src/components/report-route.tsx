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
  plain = false,
}: {
  agency: AgencyInfo | null;
  heading?: string;
  headingLevel?: 2 | 3;
  /** Sem moldura (só fios), para páginas no padrão "Luz sem excessos". */
  plain?: boolean;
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
    <div
      className={
        plain ? "space-y-4" : "space-y-4 rounded-[1.375rem] border border-border bg-surface p-5"
      }
    >
      <H className={plain ? "text-xl font-semibold tracking-[-0.02em]" : "font-semibold"}>
        {heading}
      </H>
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
