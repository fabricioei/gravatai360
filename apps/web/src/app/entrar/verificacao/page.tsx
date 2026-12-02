import type { Metadata } from "next";
import { Card, CardContent } from "@g360/ui";
import { TotpVerifyForm } from "@/components/auth-forms";

export const metadata: Metadata = { title: "Verificação em duas etapas", robots: { index: false } };

export default async function TwoFactorPage({
  searchParams,
}: {
  searchParams: Promise<{ retorno?: string }>;
}) {
  const { retorno } = await searchParams;
  return (
    <div className="container-page grid min-h-[70dvh] place-items-center py-10">
      <Card className="w-full max-w-md">
        <CardContent className="space-y-6 p-6 sm:p-8">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Verificação em duas etapas</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Digite o código exibido no seu aplicativo autenticador.
            </p>
          </div>
          <TotpVerifyForm returnTo={retorno} />
        </CardContent>
      </Card>
    </div>
  );
}
