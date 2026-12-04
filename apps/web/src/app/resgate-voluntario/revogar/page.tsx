import type { Metadata } from "next";
import { TokenAction } from "@/components/resgate/forms";

export const metadata: Metadata = {
  title: "Retirar assinatura",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { t } = await searchParams;
  return (
    <div className="container-page max-w-2xl py-16 sm:py-24">
      <p className="pill">Gravataí pela Vida</p>
      <h1 className="page-title mt-4">Retirar assinatura</h1>
      <p className="mt-4 text-lg text-muted-foreground">
        Ao confirmar, sua assinatura deixa de contar e seu nome, bairro e mensagem são apagados. Não
        dá para desfazer, mas você pode assinar de novo quando quiser.
      </p>
      <div className="mt-8">
        {t ? (
          <TokenAction kind="revogar" token={t} />
        ) : (
          <p role="alert" className="text-danger">
            Link incompleto. Abra o link exatamente como chegou no e-mail.
          </p>
        )}
      </div>
    </div>
  );
}
