"use client";
import { useState } from "react";
import { Play } from "lucide-react";

/**
 * Player do YouTube que só carrega quando a pessoa toca em "Assistir": até lá, nenhum dado do visitante
 * vai para o Google. Usa o domínio youtube-nocookie.com (modo de privacidade aprimorada do YouTube).
 */
export function YoutubePlayer({
  videoId,
  title,
  live = false,
}: {
  videoId: string;
  title: string;
  live?: boolean;
}) {
  const [on, setOn] = useState(false);
  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-[#0b192c] text-white">
      {on ? (
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0&playsinline=1`}
          title={title}
          className="absolute inset-0 size-full"
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
      ) : (
        <button
          type="button"
          onClick={() => setOn(true)}
          className="group absolute inset-0 flex size-full flex-col items-center justify-center gap-4 p-6 text-center"
        >
          <span className="flex size-16 items-center justify-center rounded-full bg-white text-[#0b192c] transition-transform duration-200 group-hover:scale-105 sm:size-20">
            <Play className="ml-1 size-7 fill-current sm:size-8" aria-hidden="true" />
          </span>
          <span className="max-w-[40ch] text-balance text-lg font-semibold leading-snug sm:text-xl">
            {live ? "Assistir à sessão ao vivo" : "Assistir à sessão gravada"}
          </span>
          <span className="max-w-[46ch] text-pretty text-xs text-white/70 sm:text-sm">
            Ao tocar, o vídeo é carregado do YouTube, canal oficial da Câmara.
          </span>
        </button>
      )}
    </div>
  );
}
