"use client";
import { useActionState, useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, LocateFixed } from "lucide-react";
import { Button, Label } from "@g360/ui";
import { REPORT_CATEGORIES, REPORT_CATEGORY, roundCoord } from "@g360/shared";
import { createReport, type ReportFormState } from "@/app/participacao/report-actions";

const area =
  "w-full rounded-xl border border-border bg-surface p-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-[invalid=true]:border-danger";
const select =
  "h-11 w-full rounded-xl border border-border bg-surface px-3 text-base aria-[invalid=true]:border-danger";

function Err({ id, text }: { id: string; text?: string }) {
  return text ? (
    <p id={id} className="text-sm text-danger">
      {text}
    </p>
  ) : null;
}

export function ReportForm() {
  const [state, action, pending] = useActionState<ReportFormState, FormData>(createReport, {
    ok: false,
  });
  const e = state.fieldErrors ?? {};
  const v = state.values ?? {};
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [geoMsg, setGeoMsg] = useState("");
  const [locating, setLocating] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => () => (preview ? URL.revokeObjectURL(preview) : undefined), [preview]);

  function locate() {
    if (!("geolocation" in navigator)) {
      setGeoMsg("Seu navegador não informa a localização. Use o ponto de referência.");
      return;
    }
    setLocating(true);
    setGeoMsg("");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setLocating(false);
        // Arredonda já no aparelho (~100 m); o servidor arredonda de novo.
        setCoords({ lat: roundCoord(p.coords.latitude), lng: roundCoord(p.coords.longitude) });
        setGeoMsg("Localização aproximada adicionada (cerca de 100 m de precisão).");
      },
      () => {
        setLocating(false);
        setGeoMsg(
          "Não foi possível obter a localização. Você pode enviar só com o ponto de referência.",
        );
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 60_000 },
    );
  }

  return (
    <form action={action} className="max-w-2xl space-y-5" noValidate>
      {state.message && (
        <div
          role="alert"
          className="space-y-3 rounded-xl border border-danger/30 bg-danger/10 p-3 text-sm"
        >
          <p className="text-danger">{state.message}</p>
          {state.nearby && state.nearby.length > 0 && (
            <ul className="space-y-2">
              {state.nearby.map((n) => (
                <li key={n.id}>
                  <Link href={`/meu-bairro/problemas/${n.id}`} className="font-medium underline">
                    A {n.distance} m: {n.description}
                  </Link>{" "}
                  <span className="text-muted-foreground">
                    ({n.supports} {n.supports === 1 ? "apoio" : "apoios"})
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <p className="text-sm text-muted-foreground">
        Não fotografe rostos nem placas de carro e não escreva dados pessoais. A foto é regravada
        sem os dados do aparelho e sem o GPS, e tudo passa por moderação antes de aparecer.
      </p>
      <div className="grid gap-1.5">
        <Label htmlFor="category">Tipo de problema</Label>
        <select
          id="category"
          name="category"
          required
          defaultValue={v.category ?? ""}
          className={select}
          aria-invalid={Boolean(e.category)}
          aria-describedby={e.category ? "category-erro" : undefined}
        >
          <option value="" disabled>
            Escolha
          </option>
          {REPORT_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {REPORT_CATEGORY[c]}
            </option>
          ))}
        </select>
        <Err id="category-erro" text={e.category} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="description">O que está acontecendo?</Label>
        <textarea
          id="description"
          name="description"
          rows={4}
          required
          defaultValue={v.description}
          maxLength={1500}
          className={area}
          aria-invalid={Boolean(e.description)}
          aria-describedby={e.description ? "description-erro" : undefined}
        />
        <Err id="description-erro" text={e.description} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="locationHint">Ponto de referência</Label>
        <p id="locationHint-dica" className="text-sm text-muted-foreground">
          Rua e bairro, esquina ou algo conhecido por perto. Não precisa do número da casa.
        </p>
        <input
          id="locationHint"
          name="locationHint"
          defaultValue={v.locationHint}
          required
          maxLength={160}
          className="h-11 w-full rounded-xl border border-border bg-surface px-3 text-base aria-[invalid=true]:border-danger"
          aria-invalid={Boolean(e.locationHint)}
          aria-describedby={`locationHint-dica${e.locationHint ? " locationHint-erro" : ""}`}
        />
        <Err id="locationHint-erro" text={e.locationHint} />
      </div>
      <div className="space-y-2">
        <Button
          type="button"
          variant="outline"
          onClick={locate}
          disabled={locating}
          className="h-auto min-h-11 whitespace-normal py-2 text-left"
        >
          {locating ? (
            <Loader2 className="animate-spin" aria-hidden="true" />
          ) : (
            <LocateFixed aria-hidden="true" />
          )}
          Usar minha localização aproximada
        </Button>
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {geoMsg}
        </p>
        <Err id="lat-erro" text={e.lat} />
        <input type="hidden" name="lat" value={coords?.lat ?? ""} />
        <input type="hidden" name="lng" value={coords?.lng ?? ""} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="photo">Foto (opcional)</Label>
        <p id="photo-dica" className="text-sm text-muted-foreground">
          JPG, PNG ou WebP, até 8 MB.
        </p>
        <input
          id="photo"
          name="photo"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          className="w-full max-w-full text-sm file:mr-3 file:h-10 file:rounded-lg file:border file:border-border file:bg-surface file:px-3"
          aria-invalid={Boolean(e.photo)}
          aria-describedby={`photo-dica${e.photo ? " photo-erro" : ""}`}
          onChange={(ev) => {
            const f = ev.currentTarget.files?.[0];
            setPreview(f ? URL.createObjectURL(f) : null);
          }}
        />
        <Err id="photo-erro" text={e.photo} />
        {preview && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={preview}
            alt="Prévia da foto escolhida"
            className="max-h-48 w-auto rounded-xl border border-border"
          />
        )}
      </div>
      {state.nearby && state.nearby.length > 0 && (
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="confirmNew" value="1" className="mt-1 size-4" />É outro
          problema: quero registrar mesmo assim
        </label>
      )}
      <Button type="submit" disabled={pending}>
        {pending && <Loader2 className="animate-spin" aria-hidden="true" />}
        Enviar para moderação
      </Button>
    </form>
  );
}
