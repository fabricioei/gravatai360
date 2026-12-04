"use client";
import { useEffect, useRef, useState } from "react";
import "maplibre-gl/dist/maplibre-gl.css";
import type { Map as MlMap } from "maplibre-gl";
import type * as GeoJSON from "geojson";
import { bandColor } from "@g360/shared";
import { GRAVATAI_CENTER, MAP_LOCALE, MAP_STYLE, loadMaplibre } from "@/components/report-map";

interface Data {
  breaks: number[];
  geojson: GeoJSON.FeatureCollection<
    GeoJSON.Geometry,
    { name: string; count: number | null; band: number | null }
  >;
}

/**
 * Mapa de calor por bairro: só os contornos oficiais coloridos pelo total agregado de assinaturas.
 * Nenhum ponto, nenhum endereço. Bairro com menos de 3 fica cinza e sem número.
 */
export function SupportMap() {
  const box = useRef<HTMLDivElement>(null);
  const [data, setData] = useState<Data | null>(null);
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let map: MlMap | null = null;
    (async () => {
      const res = await fetch("/api/resgate/bairros");
      const d = (await res.json()) as Data;
      if (cancelled) return;
      setData(d);
      const total = d.breaks.length;
      for (const f of d.geojson.features)
        (f.properties as Record<string, unknown>).color =
          f.properties.band === null ? "#e5e7eb" : bandColor(f.properties.band, total);
      const ml = await loadMaplibre();
      if (cancelled || !box.current) return;
      map = new ml.Map({
        container: box.current,
        style: MAP_STYLE,
        center: GRAVATAI_CENTER,
        zoom: 11,
        attributionControl: { compact: true },
        cooperativeGestures: true,
        locale: MAP_LOCALE,
      });
      map.addControl(new ml.NavigationControl({ showCompass: false }), "top-right");
      map.on("load", () => {
        if (!map) return;
        map.addSource("bairros", { type: "geojson", data: d.geojson });
        map.addLayer({
          id: "bairros-fill",
          type: "fill",
          source: "bairros",
          paint: { "fill-color": ["get", "color"], "fill-opacity": 0.75 },
        });
        map.addLayer({
          id: "bairros-line",
          type: "line",
          source: "bairros",
          paint: { "line-color": "#ffffff", "line-width": 1.5 },
        });
        const b = new ml.LngLatBounds();
        const walk = (c: unknown): void => {
          if (Array.isArray(c) && typeof c[0] === "number") b.extend(c as [number, number]);
          else if (Array.isArray(c)) c.forEach(walk);
        };
        d.geojson.features.forEach((f) => walk((f.geometry as GeoJSON.Polygon).coordinates));
        if (!b.isEmpty()) map.fitBounds(b, { padding: 24, duration: 0 });
        map.on("click", "bairros-fill", (e) => {
          const p = e.features?.[0]?.properties as
            | { name: string; count: number | string | null }
            | undefined;
          if (!p) return;
          const n = p.count === null || p.count === "null" ? null : Number(p.count);
          setSelected(`${p.name}: ${n === null ? "menos de 3 assinaturas" : `${n} assinatura(s)`}`);
        });
        map.on(
          "mouseenter",
          "bairros-fill",
          () => map && (map.getCanvas().style.cursor = "pointer"),
        );
        map.on("mouseleave", "bairros-fill", () => map && (map.getCanvas().style.cursor = ""));
      });
    })().catch(() => undefined);
    return () => {
      cancelled = true;
      map?.remove();
    };
  }, []);

  const breaks = data?.breaks ?? [];
  return (
    <figure className="space-y-3">
      <div
        ref={box}
        role="img"
        aria-label="Mapa dos bairros de Gravataí colorido pelo total de assinaturas confirmadas. A lista ao lado traz os mesmos números."
        className="h-[min(60vh,440px)] w-full overflow-hidden rounded-[1.25rem] bg-muted"
      />
      <p role="status" className="min-h-5 text-sm font-medium">
        {selected ?? "Toque em um bairro para ver o total."}
      </p>
      {breaks.length > 0 && (
        <figcaption className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <span aria-hidden="true" className="size-3 rounded-sm bg-[#e5e7eb]" /> menos de 3
          </span>
          {breaks.map((b, i) => (
            <span key={b} className="flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="size-3 rounded-sm"
                style={{ background: bandColor(i, breaks.length) }}
              />
              {i === 0 ? `3 a ${b}` : `${breaks[i - 1]! + 1} a ${b}`}
            </span>
          ))}
        </figcaption>
      )}
    </figure>
  );
}
