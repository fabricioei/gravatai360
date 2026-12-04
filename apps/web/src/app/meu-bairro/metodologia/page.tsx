import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import {
  PUBLIC_REPORT_STATUSES,
  REPORT_EVENT,
  REPORT_STATUS,
  REPORT_STATUS_HELP,
  REPORT_TRACK,
} from "@g360/shared";
import { StatusBadge } from "@/components/meu-bairro";

export const metadata: Metadata = {
  title: "Como funciona o Meu Bairro, Minha Voz",
  description:
    "Etapas de uma ocorrência, o que cada situação quer dizer e como calculamos os indicadores públicos.",
  alternates: { canonical: "/meu-bairro/metodologia" },
};

const INDICATORS: [string, string][] = [
  [
    "Ocorrências registradas",
    "Todas as ocorrências validadas pela moderação e publicadas, em qualquer situação (inclusive resolvidas e reabertas). Ocorrências em moderação, recusadas ou duplicadas não entram.",
  ],
  [
    "Aguardando resposta",
    "Ocorrências validadas, encaminhadas ou reabertas que ainda não têm nenhuma resposta registrada de órgão público ou vereador. O envio, sozinho, não conta como resposta.",
  ],
  [
    "Encaminhadas",
    "Ocorrências que já foram enviadas ao menos uma vez a um órgão ou representante, com o canal registrado. Continua contando depois que a ocorrência avança.",
  ],
  [
    "Em andamento",
    "Recebidas pelo órgão, com serviço em execução ou com solução informada que ainda não foi confirmada.",
  ],
  [
    "Resolvidas",
    "Só ocorrências com solução confirmada: por quem registrou ou pela equipe, com foto ou visita. Uma resposta ou um aviso de solução, sozinhos, nunca contam como resolvida.",
  ],
  [
    "Tempo médio de resposta",
    "Média do tempo entre a validação da ocorrência e a primeira resposta registrada (confirmação de recebimento pelo órgão ou resposta de vereador). Só entram ocorrências que já tiveram resposta; o número ao lado diz quantas. Registros antigos sem data de validação usam a data de registro.",
  ],
  [
    "Taxa de resolução",
    "Resolvidas dividido por registradas, no mesmo período e com os mesmos filtros.",
  ],
];

export default function MethodologyPage() {
  return (
    <div className="container-page max-w-3xl pb-28 pt-6 sm:pb-16 sm:pt-10">
      <Link
        href="/meu-bairro"
        className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Meu Bairro, Minha Voz
      </Link>
      <h1 className="mt-3 text-balance text-[2rem] font-semibold leading-[1.05] tracking-[-0.04em] sm:text-5xl">
        Como funciona e como calculamos
      </h1>
      <p className="mt-4 text-lg leading-relaxed text-muted-foreground">
        O Gravataí360 é independente e apartidário. Não somos a Prefeitura nem a Câmara: registrar
        aqui não abre protocolo oficial. A equipe encaminha aos canais oficiais e mostra, com data,
        cada passo do caminho.
      </p>

      <section aria-labelledby="etapas" className="mt-12 space-y-4">
        <h2 id="etapas" className="section-title">
          As etapas de uma ocorrência
        </h2>
        <ol className="row-plain">
          {REPORT_TRACK.map((k, i) => (
            <li key={k} className="flex gap-4 py-4">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent-soft text-sm font-semibold text-accent-strong">
                {i + 1}
              </span>
              <span className="pt-1 font-medium">{REPORT_EVENT[k]}</span>
            </li>
          ))}
        </ol>
        <p className="text-muted-foreground">
          Se o problema voltar ou não tiver sido resolvido de verdade, a ocorrência é reaberta e a
          linha do tempo continua. Nada é apagado: correções viram novas etapas.
        </p>
      </section>

      <section aria-labelledby="situacoes" className="mt-12 space-y-4">
        <h2 id="situacoes" className="section-title">
          O que cada situação quer dizer
        </h2>
        <dl className="divide-y divide-border border-y border-border">
          {[...PUBLIC_REPORT_STATUSES, "DUPLICATE" as const].map((k) => (
            <div key={k} className="space-y-1 py-4">
              <dt>
                <StatusBadge status={k} />
                <span className="sr-only"> {REPORT_STATUS[k]}</span>
              </dt>
              <dd className="text-muted-foreground">{REPORT_STATUS_HELP[k]}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="indicadores" className="mt-12 space-y-4">
        <h2 id="indicadores" className="section-title">
          Como calculamos os indicadores
        </h2>
        <p className="text-muted-foreground">
          Os números são calculados direto do banco a cada visita. Nada é estimado ou arredondado
          para cima, e não mostramos números de exemplo.
        </p>
        <dl className="divide-y divide-border border-y border-border">
          {INDICATORS.map(([k, v]) => (
            <div key={k} className="space-y-1 py-4">
              <dt className="font-semibold">{k}</dt>
              <dd className="text-muted-foreground">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="privacidade" className="mt-12 space-y-3">
        <h2 id="privacidade" className="section-title">
          Privacidade
        </h2>
        <ul className="list-disc space-y-2 pl-5 text-muted-foreground">
          <li>
            As fotos são regravadas no servidor sem localização (GPS) e sem os dados do aparelho.
          </li>
          <li>A localização é guardada aproximada, com cerca de 100 metros de precisão.</li>
          <li>
            Antes de publicar, uma pessoa da equipe confere se há rostos, placas de veículos ou
            dados pessoais. Se houver, a foto não é publicada.
          </li>
          <li>
            Quem pede anonimato aparece como “Morador anônimo”. A equipe sabe quem enviou só para
            avisar sobre o andamento.
          </li>
          <li>
            Cada conta apoia uma ocorrência uma única vez, e quem registrou não conta como apoio.
          </li>
        </ul>
        <p className="text-sm">
          <Link href="/privacidade" className="underline">
            Política de privacidade completa
          </Link>
        </p>
      </section>
    </div>
  );
}
