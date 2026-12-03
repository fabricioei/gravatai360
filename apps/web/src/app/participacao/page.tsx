import type { Metadata } from "next";
import Link from "next/link";
import { IndexList } from "@/components/index-list";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = {
  title: "Participação",
  description: "Pergunte aos representantes, apresente ideias e opine em consultas públicas.",
};

const SECTIONS = [
  {
    href: "/minha-voz",
    title: "Minha Voz",
    text: "Pergunte a um vereador ou ao prefeito e acompanhe a resposta.",
  },
  {
    href: "/ideias",
    title: "Ideias para Gravataí",
    text: "Proponha melhorias para a cidade e apoie as ideias de outras pessoas.",
  },
  {
    href: "/consultas",
    title: "Consultas públicas",
    text: "Diga o que pensa sobre projetos em discussão. É consultivo: não substitui o voto dos representantes.",
  },
  {
    href: "/notificacoes",
    title: "Meus avisos",
    text: "Respostas às suas perguntas e novidades do que você acompanha.",
  },
];

export default function ParticipationPage() {
  return (
    <>
      <PageHeader
        eyebrow="Participação"
        title="Participação"
        description="Tudo o que é enviado passa por moderação humana antes de aparecer. Em público, mostramos só o primeiro nome de quem participou."
      />
      <div className="container-page py-8 sm:py-12">
        <IndexList items={SECTIONS} />
        <p className="mt-6 text-sm text-muted-foreground">
          Regras de convivência e moderação:{" "}
          <Link href="/termos" className="underline">
            termos de uso
          </Link>
          .
        </p>
      </div>
    </>
  );
}
