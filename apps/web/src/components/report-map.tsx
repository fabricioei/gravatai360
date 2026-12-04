"use client";
import { useEffect, useRef, useState } from "react";
import "maplibre-gl/dist/maplibre-gl.css";
import type { GeoJSONSource, Map as MlMap, MapMouseEvent } from "maplibre-gl";
import type * as GeoJSON from "geojson";
import { Flame, Layers } from "lucide-react";
import { CITY_BOX, REPORT_STATUS, type ReportStatusKey } from "@g360/shared";

export const MAP_STYLE =
  process.env.NEXT_PUBLIC_MAP_STYLE_URL ?? "https://tiles.openfreemap.org/styles/liberty";
export const GRAVATAI_CENTER: [number, number] = [-50.992, -29.944];
export const CITY_BOUNDS: [[number, number], [number, number]] = [
  [CITY_BOX.minLng, CITY_BOX.minLat],
  [CITY_BOX.maxLng, CITY_BOX.maxLat],
];

/** Cor da borda do marcador conforme a situação (a cor de dentro é a da categoria). */
export const STATUS_RING: Record<string, string> = {
  REGISTERED: "#b45309",
  FORWARDED: "#1d5fbf",
  ACKNOWLEDGED: "#1d5fbf",
  IN_PROGRESS: "#1d5fbf",
  SOLUTION_REPORTED: "#6a4bdc",
  RESOLVED: "#0b7a4f",
  REOPENED: "#c0272d",
};
const LEGEND: [string, string][] = [
  ["Aguardando", STATUS_RING.REGISTERED!],
  ["Encaminhada ou em andamento", STATUS_RING.FORWARDED!],
  ["Solução informada", STATUS_RING.SOLUTION_REPORTED!],
  ["Resolvida", STATUS_RING.RESOLVED!],
  ["Reaberta", STATUS_RING.REOPENED!],
];

/** Fundo liso usado quando o estilo do mapa não carrega. */
const FALLBACK_STYLE = {
  version: 8 as const,
  sources: {},
  layers: [{ id: "fundo", type: "background" as const, paint: { "background-color": "#e9edf1" } }],
};

/** Textos dos controles do mapa em português (leitores de tela e dicas). */
export const MAP_LOCALE: Record<string, string> = {
  "AttributionControl.ToggleAttribution": "Mostrar ou esconder os créditos do mapa",
  "AttributionControl.MapFeedback": "Corrigir o mapa",
  "GeolocateControl.FindMyLocation": "Mostrar minha localização",
  "GeolocateControl.LocationNotAvailable": "Localização indisponível",
  "NavigationControl.ResetBearing": "Voltar o norte para cima",
  "NavigationControl.ZoomIn": "Aproximar",
  "NavigationControl.ZoomOut": "Afastar",
  "Popup.Close": "Fechar",
};

/** Carrega o MapLibre só no navegador, com o worker servido pelo próprio site. */
export async function loadMaplibre() {
  const ml = await import("maplibre-gl");
  ml.setWorkerUrl("/vendor/maplibre/maplibre-gl-worker.mjs?v=6.19.0");
  return ml;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  children: (Node | string)[] = [],
) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children);
  return e;
}

/**
 * Mapa das ocorrências: agrupamento de pontos próximos, cor por categoria, borda por situação,
 * mapa de calor e "minha localização". Conteúdo de cidadãos entra no balão como texto (sem HTML).
 */
export function ReportMap({
  query = "",
  outline,
  height = "min(70vh, 560px)",
  label = "Mapa das ocorrências de Gravataí",
}: {
  query?: string;
  /** Contorno do bairro (GeoJSON) para as páginas por bairro. */
  outline?: GeoJSON.Geometry | null;
  height?: string;
  label?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MlMap | null>(null);
  const [failed, setFailed] = useState(false);
  const [count, setCount] = useState<number | null>(null);
  const [heat, setHeat] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let map: MlMap | null = null;
    (async () => {
      try {
        const ml = await loadMaplibre();
        if (cancelled || !box.current) return;
        map = new ml.Map({
          container: box.current,
          style: MAP_STYLE,
          center: GRAVATAI_CENTER,
          zoom: 12,
          maxBounds: [
            [CITY_BOX.minLng - 0.2, CITY_BOX.minLat - 0.2],
            [CITY_BOX.maxLng + 0.2, CITY_BOX.maxLat + 0.2],
          ],
          attributionControl: { compact: true },
          cooperativeGestures: true,
          locale: {
            ...MAP_LOCALE,
            "CooperativeGesturesHandler.WindowsHelpText":
              "Use Ctrl + rolagem para aproximar o mapa",
            "CooperativeGesturesHandler.MacHelpText": "Use ⌘ + rolagem para aproximar o mapa",
            "CooperativeGesturesHandler.MobileHelpText": "Use dois dedos para mover o mapa",
          },
        });
        mapRef.current = map;
        map.addControl(new ml.NavigationControl({ showCompass: false }), "top-right");
        map.addControl(
          new ml.GeolocateControl({
            positionOptions: { enableHighAccuracy: true },
            trackUserLocation: false,
          }),
          "top-right",
        );
        // Se o estilo do mapa de fundo não carregar (rede ou serviço fora do ar), os pontos aparecem
        // sobre um fundo liso, em vez de o mapa ficar vazio.
        let fellBack = false;
        map.on("error", () => {
          if (fellBack || !map || map.isStyleLoaded()) return;
          fellBack = true;
          map.setStyle(FALLBACK_STYLE);
        });
        const res = await fetch(`/api/meu-bairro/mapa${query ? `?${query}` : ""}`);
        const data = (await res.json()) as GeoJSON.FeatureCollection;
        if (cancelled) return;
        setCount(data.features.length);
        const ready = () => {
          if (!map) return;
          if (outline) {
            map.addSource("outline", { type: "geojson", data: outline });
            map.addLayer({
              id: "outline-fill",
              type: "fill",
              source: "outline",
              paint: { "fill-color": "#0b7169", "fill-opacity": 0.06 },
            });
            map.addLayer({
              id: "outline-line",
              type: "line",
              source: "outline",
              paint: { "line-color": "#0b7169", "line-width": 2 },
            });
          }
          map.addSource("reports", {
            type: "geojson",
            data,
            cluster: true,
            clusterRadius: 48,
            clusterMaxZoom: 15,
          });
          map.addSource("reports-heat", { type: "geojson", data });
          map.addLayer({
            id: "heat",
            type: "heatmap",
            source: "reports-heat",
            layout: { visibility: "none" },
            paint: {
              "heatmap-radius": ["interpolate", ["linear"], ["zoom"], 10, 14, 16, 36],
              "heatmap-intensity": ["interpolate", ["linear"], ["zoom"], 10, 0.6, 16, 1.4],
              "heatmap-color": [
                "interpolate",
                ["linear"],
                ["heatmap-density"],
                0,
                "rgba(36,198,200,0)",
                0.3,
                "#9ee6da",
                0.6,
                "#f59e0b",
                1,
                "#c0272d",
              ],
              "heatmap-opacity": 0.85,
            },
          });
          map.addLayer({
            id: "clusters",
            type: "circle",
            source: "reports",
            filter: ["has", "point_count"],
            paint: {
              "circle-color": "#0b192c",
              "circle-opacity": 0.88,
              "circle-radius": ["step", ["get", "point_count"], 16, 10, 20, 50, 26],
              "circle-stroke-width": 3,
              "circle-stroke-color": "#ffffff",
            },
          });
          if (!fellBack)
            map.addLayer({
              id: "cluster-count",
              type: "symbol",
              source: "reports",
              filter: ["has", "point_count"],
              layout: {
                "text-field": ["get", "point_count_abbreviated"],
                "text-size": 13,
                "text-font": ["Noto Sans Regular"],
              },
              paint: { "text-color": "#ffffff" },
            });
          map.addLayer({
            id: "points",
            type: "circle",
            source: "reports",
            filter: ["!", ["has", "point_count"]],
            paint: {
              "circle-color": ["get", "color"],
              "circle-radius": 8,
              "circle-stroke-width": 3,
              "circle-stroke-color": [
                "match",
                ["get", "status"],
                ...Object.entries(STATUS_RING).flat(),
                "#475569",
              ] as unknown as string,
            },
          });
          map.on("click", "clusters", async (e: MapMouseEvent) => {
            const f = map!.queryRenderedFeatures(e.point, { layers: ["clusters"] })[0];
            if (!f) return;
            const src = map!.getSource("reports") as GeoJSONSource;
            const zoom = await src.getClusterExpansionZoom(f.properties.cluster_id as number);
            map!.easeTo({
              center: (f.geometry as GeoJSON.Point).coordinates as [number, number],
              zoom,
            });
          });
          map.on("click", "points", (e: MapMouseEvent) => {
            const f = map!.queryRenderedFeatures(e.point, { layers: ["points"] })[0];
            if (!f) return;
            const p = f.properties as Record<string, string | null>;
            const node = el("div", { className: "g360-pop" }, [
              ...(p.photo
                ? [
                    el("img", {
                      src: `/api/fotos/${p.photo}`,
                      alt: "",
                      loading: "lazy",
                      className: "g360-pop-img",
                    }),
                  ]
                : []),
              el("p", { className: "g360-pop-meta" }, [
                `${REPORT_STATUS[p.status as ReportStatusKey] ?? ""} · ${p.category ?? ""}`,
              ]),
              el("p", { className: "g360-pop-title" }, [p.title ?? ""]),
              el("p", { className: "g360-pop-meta" }, [p.place ?? ""]),
              el(
                "a",
                {
                  href: `/meu-bairro/ocorrencias/${encodeURIComponent(p.protocol ?? "")}`,
                  className: "g360-pop-link",
                },
                ["Ver ocorrência"],
              ),
            ]);
            new ml.Popup({ offset: 12, maxWidth: "260px" })
              .setLngLat((f.geometry as GeoJSON.Point).coordinates as [number, number])
              .setDOMContent(node)
              .addTo(map!);
          });
          for (const id of ["clusters", "points"]) {
            map.on("mouseenter", id, () => (map!.getCanvas().style.cursor = "pointer"));
            map.on("mouseleave", id, () => (map!.getCanvas().style.cursor = ""));
          }
          // Enquadra os pontos (ou o bairro).
          const b = new ml.LngLatBounds();
          const add = (c: unknown) => {
            if (Array.isArray(c) && typeof c[0] === "number") b.extend(c as [number, number]);
            else if (Array.isArray(c)) c.forEach(add);
          };
          if (outline && "coordinates" in outline) add(outline.coordinates);
          else data.features.forEach((f) => add((f.geometry as GeoJSON.Point).coordinates));
          if (!b.isEmpty()) map.fitBounds(b, { padding: 48, maxZoom: 15, duration: 0 });
        };
        let done = false;
        const once = () => {
          if (done) return;
          done = true;
          ready();
        };
        if (map.isStyleLoaded()) once();
        else {
          map.once("load", once);
          map.on("style.load", once);
        }
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
      map?.remove();
      mapRef.current = null;
    };
  }, [query, outline]);

  function toggleHeat() {
    const m = mapRef.current;
    const next = !heat;
    setHeat(next);
    if (!m?.getLayer("heat")) return;
    m.setLayoutProperty("heat", "visibility", next ? "visible" : "none");
    for (const id of ["clusters", "cluster-count", "points"])
      if (m.getLayer(id)) m.setLayoutProperty(id, "visibility", next ? "none" : "visible");
  }

  if (failed)
    return (
      <p className="border-y border-border py-6 text-muted-foreground">
        O mapa não abriu neste aparelho. As mesmas ocorrências estão na lista.
      </p>
    );

  return (
    <div className="space-y-3">
      <div className="relative overflow-hidden rounded-[1.75rem] border border-border bg-muted">
        <div ref={box} role="region" aria-label={label} style={{ height }} />
        <button
          type="button"
          onClick={toggleHeat}
          aria-pressed={heat}
          className="press absolute left-3 top-3 inline-flex h-10 items-center gap-2 rounded-full bg-surface px-4 text-sm font-medium ring-1 ring-border"
        >
          {heat ? (
            <Layers className="size-4" aria-hidden="true" />
          ) : (
            <Flame className="size-4" aria-hidden="true" />
          )}
          {heat ? "Ver pontos" : "Mapa de calor"}
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
        <span aria-live="polite">
          {count === null
            ? "Carregando o mapa…"
            : `${count} ${count === 1 ? "ocorrência com local" : "ocorrências com local"} no mapa`}
        </span>
        {LEGEND.map(([l, c]) => (
          <span key={l} className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="inline-block size-3 rounded-full border-[3px] bg-surface"
              style={{ borderColor: c }}
            />
            {l}
          </span>
        ))}
        <span>A cor de dentro é a da categoria. Os pontos são aproximados (cerca de 100 m).</span>
      </div>
    </div>
  );
}
