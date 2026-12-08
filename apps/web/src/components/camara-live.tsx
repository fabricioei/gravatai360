import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getCamaraLive, liveSince } from "@/lib/camara-live";

/** Ponto vermelho pulsando (o pulso some com "reduzir movimento"). */
export function LiveDot({ className = "" }: { className?: string }) {
  return (
    <span className={`relative inline-flex size-2.5 shrink-0 ${className}`} aria-hidden="true">
      <span className="absolute inset-0 rounded-full bg-[#ff4d4f] opacity-70 motion-safe:animate-ping" />
      <span className="relative inline-flex size-2.5 rounded-full bg-[#ff4d4f]" />
    </span>
  );
}

/**
 * Faixa fina no topo de todas as páginas enquanto a Câmara transmite uma sessão ao vivo.
 * Fora do ao vivo (ou sem resposta do YouTube) não ocupa espaço nenhum.
 */
export async function CamaraLiveBanner() {
  const status = await getCamaraLive();
  const live = status?.live;
  if (!live) return null;
  const since = liveSince(live.startedAt);
  return (
    <div className="bg-[#0b192c] text-white">
      <Link
        href="/ao-vivo"
        className="container-page group flex min-h-11 items-center gap-3 py-2 text-sm"
      >
        <LiveDot />
        <span className="font-semibold tracking-wide">AO VIVO</span>
        <span className="h-4 w-px shrink-0 bg-white/25" aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate text-white/85">
          <span className="sm:hidden">Sessão da Câmara agora</span>
          <span className="hidden sm:inline">
            Câmara de Gravataí: {live.title}
            {since && <span className="text-white/60"> · {since}</span>}
          </span>
        </span>
        <span className="inline-flex shrink-0 items-center gap-1.5 font-medium text-[#7fe3d6] group-hover:text-white">
          Assistir
          <ArrowRight
            className="size-4 transition-transform duration-200 group-hover:translate-x-0.5"
            aria-hidden="true"
          />
        </span>
      </Link>
    </div>
  );
}
