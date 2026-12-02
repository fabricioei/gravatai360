import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Card, CardContent } from "@g360/ui";
import { SignInForm } from "@/components/auth-forms";
import { enabledSocialProviders } from "@/lib/auth";
import { getSession, safeReturnTo } from "@/lib/authz";

export const metadata: Metadata = { title: "Entrar", robots: { index: false } };

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ retorno?: string }>;
}) {
  const { retorno } = await searchParams;
  if (await getSession()) redirect(safeReturnTo(retorno, "/perfil"));
  return (
    <div className="container-page grid min-h-[70dvh] place-items-center py-10">
      <Card className="w-full max-w-md">
        <CardContent className="space-y-6 p-6 sm:p-8">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Entrar no Gravataí360</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Consultar informações públicas não exige cadastro. A conta serve para participar e
              acompanhar temas.
            </p>
          </div>
          <SignInForm returnTo={retorno} providers={enabledSocialProviders} />
        </CardContent>
      </Card>
    </div>
  );
}
