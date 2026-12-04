import type { Metadata } from "next";
import { TokenAction } from "@/components/resgate/forms";

export const metadata: Metadata = {
  title: "Apagar recado do mural",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { t } = await searchParams;
  return (
    <div className="container-page max-w-2xl py-16 sm:py-24">
      <p className="pill">Gravataí pela Vida</p>
      <h1 className="page-title mt-4">Apagar recado do mural</h1>
      <p className="mt-4 text-lg text-muted-foreground">
        Ao confirmar, o recado e a foto enviados ao mural são apagados de vez.
      </p>
      <div className="mt-8">
        {t ? (
          <TokenAction kind="remover" token={t} />
        ) : (
          <p role="alert" className="text-danger">
            Link incompleto. Abra o link exatamente como chegou no e-mail.
          </p>
        )}
      </div>
    </div>
  );
}
