import type { Metadata } from "next";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@g360/ui";
import { requiresMfa } from "@g360/shared";
import { PageHeader } from "@/components/page-header";
import { MfaSetup } from "@/components/mfa-setup";
import { requireUser } from "@/lib/authz";

export const metadata: Metadata = { title: "Segurança da conta", robots: { index: false } };

export default async function SecurityPage({
  searchParams,
}: {
  searchParams: Promise<{ mfa?: string; retorno?: string }>;
}) {
  const { mfa, retorno } = await searchParams;
  const viewer = await requireUser("/perfil/seguranca");
  const mandatory = requiresMfa(viewer.roles);
  return (
    <>
      <PageHeader eyebrow="Perfil" title="Segurança da conta" />
      <div className="container-page py-8">
        <Card className="max-w-2xl">
          <CardHeader>
            <CardTitle>Verificação em duas etapas (MFA)</CardTitle>
            <CardDescription>
              {mandatory
                ? "Obrigatória para quem tem acesso ao painel administrativo."
                : "Opcional para cidadãos, recomendada para todos."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {mfa === "obrigatorio" && !viewer.user.twoFactorEnabled && (
              <p
                role="status"
                className="mb-4 rounded-xl border border-warning/30 bg-warning/10 p-3 text-sm"
              >
                Para acessar o painel administrativo, ative a verificação em duas etapas.
              </p>
            )}
            <MfaSetup enabled={Boolean(viewer.user.twoFactorEnabled)} returnTo={retorno} />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
