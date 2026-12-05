"use client";
import { useEffect, useRef, useState } from "react";
import "maplibre-gl/dist/maplibre-gl.css";
import type { Map as MlMap } from "maplibre-gl";
import { MAP_LOCALE, MAP_STYLE, loadMaplibre } from "@/components/report-map";

/** Fundo liso usado quando o estilo do mapa não carrega. */
const FALLBACK_STYLE = {
  version: 8 as const,
  sources: {},
  layers: [{ id: "fundo", type: "background" as const, paint: { "background-color": "#e9edf1" } }],
};

/** Círculo (polígono) de raio em metros em volta do ponto: mostra que o local é aproximado. */
function circle(lng: number, lat: number, meters: number, steps = 48) {
  const dLat = meters / 111_320;
  const dLng = meters / (111_320 * Math.cos((lat * Math.PI) / 180));
  const ring: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * 2 * Math.PI;
    ring.push([lng + dLng * Math.cos(a), lat + dLat * Math.sin(a)]);
  }
  return {
    type: "Feature" as const,
    properties: {},
    geometry: { type: "Polygon" as const, coordinates: [ring] },
  };
}

/**
 * Mapa de uma ocorrência: um ponto só, com a área aproximada (o ponto é salvo arredondado, cerca de
 * 100 m, para não expor a casa de ninguém). Sem "minha localização" e sem rolagem presa na página.
 */
export function ReportPointMap({
  lat,
  lng,
  color = "#0b7169",
  label = "Mapa com o local aproximado do problema",
  className = "h-[18rem] sm:h-[22rem]",
}: {
  lat: number;
  lng: number;
  color?: string;
  label?: string;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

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
          center: [lng, lat],
          zoom: 16,
          minZoom: 11,
          maxZoom: 18,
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
        map.addControl(new ml.NavigationControl({ showCompass: false }), "top-right");
        let fellBack = false;
        map.on("error", () => {
          if (fellBack || !map || map.isStyleLoaded()) return;
          fellBack = true;
          map.setStyle(FALLBACK_STYLE);
        });
        let done = false;
        const ready = () => {
          if (done || !map) return;
          done = true;
          map.addSource("area", { type: "geojson", data: circle(lng, lat, 100) });
          map.addLayer({
            id: "area-fill",
            type: "fill",
            source: "area",
            paint: { "fill-color": "#0b7169", "fill-opacity": 0.1 },
          });
          map.addLayer({
            id: "area-line",
            type: "line",
            source: "area",
            paint: { "line-color": "#0b7169", "line-width": 1.5, "line-dasharray": [2, 2] },
          });
          map.addSource("ponto", {
            type: "geojson",
            data: {
              type: "Feature",
              properties: {},
              geometry: { type: "Point", coordinates: [lng, lat] },
            },
          });
          map.addLayer({
            id: "ponto",
            type: "circle",
            source: "ponto",
            paint: {
              "circle-color": color,
              "circle-radius": 9,
              "circle-stroke-width": 3,
              "circle-stroke-color": "#ffffff",
            },
          });
        };
        if (map.isStyleLoaded()) ready();
        else {
          map.once("load", ready);
          map.on("style.load", ready);
        }
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
      map?.remove();
    };
  }, [lat, lng, color]);

  if (failed)
    return (
      <p className="border-y border-border py-6 text-sm text-muted-foreground">
        O mapa não abriu neste aparelho. Use o link abaixo para ver o local.
      </p>
    );

  return (
    <div className="overflow-hidden rounded-[1.25rem] border border-border bg-muted">
      <div ref={box} role="region" aria-label={label} className={className} />
    </div>
  );
}
