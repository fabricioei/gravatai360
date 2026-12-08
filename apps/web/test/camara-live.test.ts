import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { getCamaraLive, liveSince, pickLiveStatus, resetCamaraLiveCache, uploadsPlaylistId } =
  await import("../src/lib/camara-live");

const live = {
  id: "tzBtuzC1nBo",
  snippet: { title: "SESSÃO ORDINÁRIA 08.12.2026", liveBroadcastContent: "live" },
  liveStreamingDetails: { actualStartTime: "2026-12-08T20:00:00Z" },
  status: { embeddable: true, privacyStatus: "public" },
};
const ended = {
  id: "v_CQbvKx0XM",
  snippet: { title: "SESSÃO ORDINÁRIA 03.12.2026", liveBroadcastContent: "none" },
  liveStreamingDetails: {
    actualStartTime: "2026-12-03T20:00:00Z",
    actualEndTime: "2026-12-03T23:00:00Z",
  },
  status: { embeddable: true, privacyStatus: "public" },
};
const older = {
  ...ended,
  id: "a4r64vfHWdo",
  liveStreamingDetails: {
    actualStartTime: "2026-12-01T20:00:00Z",
    actualEndTime: "2026-12-01T22:00:00Z",
  },
};
const upcoming = {
  id: "Y4Sch8r-_1M",
  snippet: { title: "Agendada", liveBroadcastContent: "upcoming" },
  liveStreamingDetails: { scheduledStartTime: "2026-12-10T20:00:00Z" },
};

describe("pickLiveStatus", () => {
  it("acha a transmissão ao vivo e a última sessão gravada", () => {
    const s = pickLiveStatus([upcoming, older, live, ended]);
    expect(s.live?.videoId).toBe("tzBtuzC1nBo");
    expect(s.lastRecorded?.videoId).toBe("v_CQbvKx0XM");
  });
  it("agendada não conta como ao vivo", () => {
    expect(pickLiveStatus([upcoming]).live).toBeNull();
  });
  it("ignora vídeo não público ou com id estranho", () => {
    const priv = { ...live, status: { privacyStatus: "unlisted" } };
    const bad = { ...live, id: "<script>" };
    expect(pickLiveStatus([priv, bad]).live).toBeNull();
  });
  it("respeita quando o canal não libera incorporação", () => {
    const s = pickLiveStatus([{ ...live, status: { embeddable: false, privacyStatus: "public" } }]);
    expect(s.live?.embeddable).toBe(false);
  });
});

describe("uploadsPlaylistId", () => {
  it("troca UC por UU", () => {
    expect(uploadsPlaylistId("UC-fyfw7PSa-WFhfNbMwkWcw")).toBe("UU-fyfw7PSa-WFhfNbMwkWcw");
    expect(uploadsPlaylistId("xyz")).toBeNull();
  });
});

describe("liveSince", () => {
  const now = Date.parse("2026-12-08T21:10:00Z");
  it("formata minutos e horas", () => {
    expect(liveSince("2026-12-08T21:05:00Z", now)).toBe("há 5 min");
    expect(liveSince("2026-12-08T20:00:00Z", now)).toBe("há 1 h 10 min");
    expect(liveSince(null, now)).toBeNull();
  });
});

describe("getCamaraLive", () => {
  afterEach(() => {
    resetCamaraLiveCache();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("sem chave não consulta nada", async () => {
    vi.stubEnv("YOUTUBE_API_KEY", "");
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    expect(await getCamaraLive()).toBeNull();
    expect(f).not.toHaveBeenCalled();
  });

  it("consulta uma vez e usa o cache", async () => {
    vi.stubEnv("YOUTUBE_API_KEY", "chave");
    const f = vi.fn(async (url: string) => {
      const body = url.includes("/playlistItems")
        ? {
            items: [
              { contentDetails: { videoId: live.id } },
              { contentDetails: { videoId: ended.id } },
            ],
          }
        : { items: [live, ended] };
      return new Response(JSON.stringify(body), { status: 200 });
    });
    vi.stubGlobal("fetch", f);
    const a = await getCamaraLive();
    const b = await getCamaraLive();
    expect(a?.live?.videoId).toBe("tzBtuzC1nBo");
    expect(b).toBe(a);
    expect(f).toHaveBeenCalledTimes(2);
    expect(String(f.mock.calls[0]?.[0])).toContain("playlistId=UU-fyfw7PSa-WFhfNbMwkWcw");
  });

  it("falha em silêncio", async () => {
    vi.stubEnv("YOUTUBE_API_KEY", "chave");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("quota", { status: 403 })),
    );
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await getCamaraLive()).toBeNull();
  });
});
