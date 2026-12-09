import { ShareButton } from "@/components/bill/share-button";
import { SITE } from "@/lib/site";

/**
 * Botão de compartilhar de uma página: WhatsApp primeiro, com texto pronto e neutro, e a imagem do cartão
 * para baixar ou mandar nos stories quando a página tem uma.
 */
export function PageShare({
  path,
  title,
  text,
  imageBase,
  className = "mt-6",
}: {
  path: string;
  title: string;
  text: string;
  imageBase?: string;
  className?: string;
}) {
  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`}>
      <ShareButton url={`${SITE.url}${path}`} title={title} text={text} imageBase={imageBase} />
    </div>
  );
}
