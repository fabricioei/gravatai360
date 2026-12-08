import "server-only";

/**
 * Transmissão ao vivo da Câmara de Gravataí no YouTube (canal oficial @CâmaraMunicipaldeGravataí).
 *
 * Como funciona: só pela API oficial do YouTube (YouTube Data API v3, chave em YOUTUBE_API_KEY). Nunca no
 * navegador do visitante: o servidor consulta, guarda o resultado em memória por pouco tempo e todas as
 * páginas usam a mesma resposta. Duas chamadas baratas por consulta (1 unidade de cota cada):
 *   1. playlistItems.list da lista de envios do canal (UU…): os vídeos mais recentes, inclusive o ao vivo;
 *   2. videos.list desses vídeos: diz qual está ao vivo agora (liveBroadcastContent = "live").
 * Com o cache abaixo são no máximo ~2.900 unidades por dia (a cota gratuita é de 10.000).
 *
 * Sem chave, com erro ou demora, nada aparece no site (falha silenciosa). Não lemos páginas nem o feed RSS
 * do YouTube: o robots.txt do YouTube proíbe /feeds/videos.xml e os termos pedem o uso da API.
 */

/** Canal oficial da Câmara (conferido em 08/12/2026 na página do canal). */
export const CAMARA_YOUTUBE_CHANNEL_ID = "UC-fyfw7PSa-WFhfNbMwkWcw";
export const CAMARA_YOUTUBE_URL = "https://www.youtube.com/@C%C3%A2maraMunicipaldeGravata%C3%AD";

const API = "https://www.googleapis.com/youtube/v3";
/** Enquanto há sessão ao vivo, confere a cada minuto (para a faixa sumir logo que acabar). */
const TTL_LIVE_MS = 60_000;
/** Fora do ao vivo, a cada dois minutos. */
const TTL_IDLE_MS = 120_000;
/** Depois de um erro, espera um pouco antes de tentar de novo (não gasta cota à toa). */
const TTL_ERROR_MS = 60_000;
/** Resposta "ao vivo" antiga demais não é mostrada mesmo se a API estiver fora do ar. */
const STALE_LIVE_MS = 10 * 60_000;
const TIMEOUT_MS = 4_000;

export type CamaraVideo = {
  videoId: string;
  title: string;
  /** Início real da transmissão (ISO), quando o YouTube informa. */
  startedAt: string | null;
  /** O dono do canal permite tocar o vídeo fora do YouTube. */
  embeddable: boolean;
};

export type CamaraLiveStatus = {
  /** Transmissão acontecendo agora, ou null. */
  live: CamaraVideo | null;
  /** Última transmissão já encerrada (sessão gravada), ou null. */
  lastRecorded: (CamaraVideo & { endedAt: string | null }) | null;
  /** Quando o YouTube foi consultado (ISO). */
  checkedAt: string;
};

/** Formato mínimo da resposta de videos.list que usamos. */
export type YoutubeVideoItem = {
  id?: string;
  snippet?: { title?: string; liveBroadcastContent?: string; publishedAt?: string };
  liveStreamingDetails?: {
    actualStartTime?: string;
    actualEndTime?: string;
    scheduledStartTime?: string;
  };
  status?: { embeddable?: boolean; privacyStatus?: string };
};

const VIDEO_ID = /^[\w-]{11}$/;

/** A lista de envios de um canal é o id do canal com "UU" no lugar de "UC". */
export function uploadsPlaylistId(channelId: string) {
  return channelId.startsWith("UC") ? `UU${channelId.slice(2)}` : null;
}

function toVideo(item: YoutubeVideoItem): CamaraVideo | null {
  const id = item.id ?? "";
  if (!VIDEO_ID.test(id)) return null;
  if (item.status?.privacyStatus && item.status.privacyStatus !== "public") return null;
  const title = (item.snippet?.title ?? "").trim() || "Sessão da Câmara";
  return {
    videoId: id,
    title: title.slice(0, 200),
    startedAt: item.liveStreamingDetails?.actualStartTime ?? null,
    embeddable: item.status?.embeddable !== false,
  };
}

/** Decide, a partir da resposta de videos.list, o que está ao vivo e qual foi a última sessão gravada. */
export function pickLiveStatus(
  items: YoutubeVideoItem[],
  checkedAt = new Date().toISOString(),
): CamaraLiveStatus {
  let live: CamaraVideo | null = null;
  let lastRecorded: CamaraLiveStatus["lastRecorded"] = null;
  for (const item of items) {
    const details = item.liveStreamingDetails;
    const isLive =
      item.snippet?.liveBroadcastContent === "live" &&
      Boolean(details?.actualStartTime) &&
      !details?.actualEndTime;
    const video = toVideo(item);
    if (!video) continue;
    if (isLive) {
      // Se houver mais de uma (raro), fica a que começou por último.
      if (!live || (video.startedAt ?? "") > (live.startedAt ?? "")) live = video;
    } else if (details?.actualEndTime) {
      const endedAt = details.actualEndTime;
      if (!lastRecorded || endedAt > (lastRecorded.endedAt ?? "")) {
        lastRecorded = { ...video, endedAt };
      }
    }
  }
  return { live, lastRecorded, checkedAt };
}

async function getJson(url: string, signal: AbortSignal) {
  const res = await fetch(url, {
    signal,
    cache: "no-store",
    headers: { accept: "application/json" },
  });
  if (!res.ok) throw new Error(`YouTube API respondeu ${res.status}`);
  return (await res.json()) as unknown;
}

/** Consulta o YouTube agora (sem cache). Lança erro em falha; quem chama decide o que fazer. */
export async function fetchCamaraLive(
  apiKey: string,
  channelId = CAMARA_YOUTUBE_CHANNEL_ID,
): Promise<CamaraLiveStatus> {
  const playlist = uploadsPlaylistId(channelId);
  if (!playlist) throw new Error("Canal inválido");
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  const key = encodeURIComponent(apiKey);
  const list = (await getJson(
    `${API}/playlistItems?part=contentDetails&maxResults=8&playlistId=${playlist}&key=${key}`,
    signal,
  )) as { items?: { contentDetails?: { videoId?: string } }[] };
  const ids = (list.items ?? [])
    .map((i) => i.contentDetails?.videoId ?? "")
    .filter((id) => VIDEO_ID.test(id));
  if (ids.length === 0)
    return { live: null, lastRecorded: null, checkedAt: new Date().toISOString() };
  const videos = (await getJson(
    `${API}/videos?part=snippet,liveStreamingDetails,status&id=${ids.join(",")}&key=${key}`,
    signal,
  )) as { items?: YoutubeVideoItem[] };
  return pickLiveStatus(videos.items ?? []);
}

type CacheEntry = { status: CamaraLiveStatus | null; expires: number; okAt: number };
let cache: CacheEntry | null = null;
let inflight: Promise<CamaraLiveStatus | null> | null = null;

/** Só para testes. */
export function resetCamaraLiveCache() {
  cache = null;
  inflight = null;
}

function demoStatus(): CamaraLiveStatus | null {
  // Somente fora de produção, para ver a faixa e o player no computador de quem desenvolve.
  const id = process.env.NODE_ENV !== "production" ? process.env.CAMARA_LIVE_DEMO_VIDEO : undefined;
  if (!id || !VIDEO_ID.test(id)) return null;
  return {
    live: {
      videoId: id,
      title: "Sessão ordinária (demonstração local)",
      startedAt: new Date(Date.now() - 25 * 60_000).toISOString(),
      embeddable: true,
    },
    lastRecorded: null,
    checkedAt: new Date().toISOString(),
  };
}

/**
 * Situação da transmissão, com cache em memória. Nunca lança erro: sem chave ou com falha devolve null
 * (ou a última resposta boa, sem o "ao vivo" se ela tiver mais de 10 minutos).
 */
export async function getCamaraLive(now = Date.now()): Promise<CamaraLiveStatus | null> {
  const demo = demoStatus();
  if (demo) return demo;
  const apiKey = process.env.YOUTUBE_API_KEY?.trim();
  if (!apiKey || process.env.CAMARA_LIVE_ENABLED === "false") return null;
  if (cache && cache.expires > now) return cache.status;
  inflight ??= (async () => {
    try {
      const status = await fetchCamaraLive(
        apiKey,
        process.env.CAMARA_YOUTUBE_CHANNEL_ID?.trim() || undefined,
      );
      const t = Date.now();
      cache = { status, okAt: t, expires: t + (status.live ? TTL_LIVE_MS : TTL_IDLE_MS) };
      return status;
    } catch (err) {
      const t = Date.now();
      const previous = cache?.status ?? null;
      const fresh = cache && t - cache.okAt < STALE_LIVE_MS;
      const status = previous && !fresh ? { ...previous, live: null } : previous;
      cache = { status, okAt: cache?.okAt ?? 0, expires: t + TTL_ERROR_MS };
      console.warn("[camara-live] consulta ao YouTube falhou:", (err as Error).message);
      return status;
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

/** "há 25 min", "há 1 h 10 min" — quanto tempo a transmissão já tem. */
export function liveSince(startedAt: string | null, now = Date.now()) {
  if (!startedAt) return null;
  const min = Math.floor((now - Date.parse(startedAt)) / 60_000);
  if (!Number.isFinite(min) || min < 0) return null;
  if (min < 1) return "começou agora";
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `há ${h} h ${m} min` : `há ${h} h`;
}
