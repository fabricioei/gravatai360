import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@g360/ui";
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
      <div className="container-page py-8">
        <ul className="grid gap-3 sm:grid-cols-2">
          {SECTIONS.map((s) => (
            <li key={s.href}>
              <Link href={s.href} className="group block h-full">
                <Card className="h-full space-y-2 p-4 group-hover:border-accent group-focus-visible:ring-2 group-focus-visible:ring-ring">
                  <span className="font-semibold">{s.title}</span>
                  <p className="text-sm text-muted-foreground">{s.text}</p>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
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
