import type { Metadata } from "next";
import Link from "next/link";
import { Download } from "lucide-react";
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@g360/ui";
import { RETENTION_DAYS } from "@g360/shared";
import { prisma } from "@g360/database";
import { DeleteAccountForm } from "@/components/delete-account-form";
import { PageHeader } from "@/components/page-header";
import { requireUser } from "@/lib/authz";

export const metadata: Metadata = { title: "Seus dados", robots: { index: false } };

export default async function MyDataPage() {
  const viewer = await requireUser("/perfil/dados");
  const credential = await prisma.account.count({
    where: { userId: viewer.user.id, providerId: "credential", password: { not: null } },
  });
  return (
    <>
      <PageHeader
        eyebrow="Perfil"
        title="Seus dados"
        description="Baixe uma cópia do que guardamos sobre você ou exclua sua conta."
      />
      <div className="container-page grid max-w-3xl gap-4 py-8">
        <Card>
          <CardHeader>
            <CardTitle>Baixar meus dados</CardTitle>
            <CardDescription>
              Um arquivo com sua conta, preferências, o que você acompanha, avisos, ideias,
              perguntas, problemas do bairro, comentários, apoios, votos em consultas e perguntas ao
              Gravi dos últimos {RETENTION_DAYS.aiQueries} dias.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Button asChild variant="outline">
              {/* Link comum (não prefetch): a rota devolve um arquivo para baixar. */}
              <a href="/api/conta/exportar" download>
                <Download /> Baixar arquivo (JSON)
              </a>
            </Button>
            <p className="text-xs text-muted-foreground">
              A senha, os códigos de acesso e o segredo da verificação em duas etapas não vão no
              arquivo.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Excluir minha conta</CardTitle>
            <CardDescription>Não dá para desfazer.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-2 text-sm leading-relaxed">
              <p>
                <strong>Apagamos:</strong> nome, e-mail, bairro, senha e formas de entrar, o que
                você acompanha, seus avisos, apoios, votos em consultas, perguntas ao Gravi,
                comentários e tudo o que você enviou e ainda não tinha sido publicado (com as
                fotos).
              </p>
              <p>
                <strong>Fica no ar, sem o seu nome:</strong> ideias, perguntas e problemas do bairro
                que já estavam publicados, porque outras pessoas apoiaram ou acompanham. Eles passam
                a aparecer como “Conta excluída”.
              </p>
              <p className="text-muted-foreground">
                Quer uma cópia antes? Baixe seus dados acima. Dúvidas: veja a{" "}
                <Link href="/privacidade" className="text-accent-strong underline">
                  política de privacidade
                </Link>
                .
              </p>
            </div>
            <DeleteAccountForm hasPassword={credential > 0} />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
