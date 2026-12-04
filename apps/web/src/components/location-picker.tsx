"use client";
import { useEffect, useRef, useState } from "react";
import "maplibre-gl/dist/maplibre-gl.css";
import type { Map as MlMap, Marker } from "maplibre-gl";
import { CITY_BOX } from "@g360/shared";
import { GRAVATAI_CENTER, MAP_LOCALE, MAP_STYLE, loadMaplibre } from "@/components/report-map";

/**
 * Mapa para escolher o ponto à mão (toque ou arraste o marcador). Se o mapa não abrir, o formulário
 * continua funcionando com o GPS e o endereço escrito.
 */
export function LocationPicker({
  value,
  onPick,
}: {
  value: { lat: number; lng: number } | null;
  onPick: (p: { lat: number; lng: number }) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MlMap | null>(null);
  const markerRef = useRef<Marker | null>(null);
  const pickRef = useRef(onPick);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    pickRef.current = onPick;
  }, [onPick]);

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
            [CITY_BOX.minLng - 0.1, CITY_BOX.minLat - 0.1],
            [CITY_BOX.maxLng + 0.1, CITY_BOX.maxLat + 0.1],
          ],
          attributionControl: { compact: true },
          locale: MAP_LOCALE,
        });
        mapRef.current = map;
        // Sem botões de zoom aqui: a barra fixa do formulário pode cobri-los no celular. Pinça, dois
        // toques e o botão "Usar minha localização" (que aproxima o mapa) bastam para marcar o ponto.
        const marker = new ml.Marker({ color: "#0b0d12", draggable: true });
        markerRef.current = marker;
        const place = (lng: number, lat: number) => {
          marker.setLngLat([lng, lat]).addTo(map!);
          pickRef.current({ lat, lng });
        };
        map.on("click", (e) => place(e.lngLat.lng, e.lngLat.lat));
        marker.on("dragend", () => {
          const p = marker.getLngLat();
          pickRef.current({ lat: p.lat, lng: p.lng });
        });
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
      map?.remove();
      mapRef.current = null;
    };
  }, []);

  // Ponto vindo de fora (GPS): move o marcador e o mapa.
  useEffect(() => {
    const map = mapRef.current;
    const marker = markerRef.current;
    if (!map || !marker || !value) return;
    const cur = marker.getLngLat?.();
    if (cur && Math.abs(cur.lat - value.lat) < 0.002 && Math.abs(cur.lng - value.lng) < 0.002)
      return;
    marker.setLngLat([value.lng, value.lat]).addTo(map);
    map.easeTo({ center: [value.lng, value.lat], zoom: 16 });
  }, [value]);

  if (failed)
    return (
      <p className="text-sm text-muted-foreground">
        O mapa não abriu neste aparelho. Use a localização do celular ou escreva o endereço.
      </p>
    );
  return (
    <div className="overflow-hidden rounded-[1.375rem] border border-border bg-muted">
      <div
        ref={box}
        role="region"
        aria-label="Mapa para marcar o local: toque no ponto do problema"
        style={{ height: "min(48vh, 340px)" }}
      />
    </div>
  );
}
