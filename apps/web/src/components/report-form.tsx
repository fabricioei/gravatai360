"use client";
import { useActionState, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  EyeOff,
  ImagePlus,
  Loader2,
  LocateFixed,
  Mic,
  MicOff,
  Send,
  User,
  X,
} from "lucide-react";
import { Button, Label } from "@g360/ui";
import { PHOTO_MAX_SIDE, REPORT_MAX_PHOTOS, roundCoord } from "@g360/shared";
import dynamic from "next/dynamic";
import {
  createReport,
  suggestReportPlace,
  type ReportFormState,
} from "@/app/participacao/report-actions";
import { CategoryIcon } from "@/components/report-icon";

export interface FormCategory {
  slug: string;
  name: string;
  icon: string;
  color: string;
}

const LocationPicker = dynamic(
  () => import("@/components/location-picker").then((m) => m.LocationPicker),
  {
    ssr: false,
    loading: () => <div className="h-[min(48vh,340px)] rounded-[1.375rem] bg-muted" />,
  },
);

const STEPS = ["Fotos", "Local", "Problema", "Enviar"] as const;
/** Em que etapa está cada campo (para voltar à etapa certa quando o servidor aponta um erro). */
const FIELD_STEP: Record<string, number> = {
  photos: 0,
  locationHint: 1,
  neighborhoodId: 1,
  lat: 1,
  category: 2,
  title: 2,
  description: 2,
};

const field =
  "w-full rounded-2xl border border-border bg-surface px-4 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-[invalid=true]:border-danger";

function Err({ id, text }: { id: string; text?: string }) {
  return text ? (
    <p id={id} className="text-sm font-medium text-danger">
      {text}
    </p>
  ) : null;
}

/**
 * Reduz a foto no próprio aparelho antes do envio (até 1600 px, JPEG). O desenho em canvas descarta
 * os metadados (EXIF/GPS); o servidor regrava de novo em WebP de qualquer forma.
 */
async function shrink(file: File): Promise<File> {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, PHOTO_MAX_SIDE / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close();
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", 0.85));
    if (!blob) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file;
  }
}

const noop = () => () => {};
function hasSpeech() {
  const w = window as unknown as Record<string, unknown>;
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start(): void;
  stop(): void;
};

export function ReportForm({
  categories,
  neighborhoods,
  initialNeighborhoodId = "",
}: {
  categories: FormCategory[];
  neighborhoods: { id: string; name: string }[];
  /** Bairro já escolhido quando a pessoa vem da página do bairro. */
  initialNeighborhoodId?: string;
}) {
  const [state, action, pending] = useActionState<ReportFormState, FormData>(createReport, {
    ok: false,
  });
  const e = state.fieldErrors ?? {};
  const [step, setStep] = useState(0);
  const [localErr, setLocalErr] = useState<Record<string, string>>({});
  const [photos, setPhotos] = useState<{ file: File; url: string }[]>([]);
  const [processing, setProcessing] = useState(false);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [geoMsg, setGeoMsg] = useState("");
  const [locating, setLocating] = useState(false);
  const [locationHint, setLocationHint] = useState("");
  const [neighborhoodId, setNeighborhoodId] = useState(initialNeighborhoodId);
  const [category, setCategory] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  const voiceSupported = useSyncExternalStore(noop, hasSpeech, () => false);
  const [listening, setListening] = useState(false);
  const voice = !voiceSupported ? "unsupported" : listening ? "listening" : "idle";
  const recRef = useRef<Recognition | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);

  const err = { ...e, ...localErr };

  // Fotos escolhidas vão para o campo de arquivo do formulário (enviado com a ação do servidor).
  useEffect(() => {
    if (!fileRef.current) return;
    const dt = new DataTransfer();
    for (const p of photos) dt.items.add(p.file);
    fileRef.current.files = dt.files;
  }, [photos]);
  useEffect(() => () => photos.forEach((p) => URL.revokeObjectURL(p.url)), []); // eslint-disable-line react-hooks/exhaustive-deps

  // Erro do servidor: volta para a etapa do primeiro campo com problema (ajuste durante a
  // renderização, padrão recomendado pelo React para estado derivado de outra mudança).
  const [seen, setSeen] = useState(state);
  if (seen !== state) {
    setSeen(state);
    const keys = Object.keys(state.fieldErrors ?? {});
    if (keys.length) setStep(Math.min(...keys.map((k) => FIELD_STEP[k] ?? 3)));
    else if (state.message) setStep(3);
  }

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    headingRef.current?.focus();
  }, [step]);

  async function addPhotos(list: FileList | null) {
    if (!list?.length) return;
    const room = REPORT_MAX_PHOTOS - photos.length;
    if (room <= 0) {
      setLocalErr({ photos: `No máximo ${REPORT_MAX_PHOTOS} fotos.` });
      return;
    }
    setProcessing(true);
    const files = await Promise.all([...list].slice(0, room).map(shrink));
    setProcessing(false);
    setLocalErr(
      list.length > room
        ? { photos: `Só as primeiras ${room} entraram (máximo ${REPORT_MAX_PHOTOS}).` }
        : {},
    );
    setPhotos((p) => [...p, ...files.map((file) => ({ file, url: URL.createObjectURL(file) }))]);
  }

  function removePhoto(i: number) {
    setPhotos((p) => {
      URL.revokeObjectURL(p[i]!.url);
      return p.filter((_, j) => j !== i);
    });
  }

  const [placeMsg, setPlaceMsg] = useState("");
  /** Ponto escolhido (GPS ou mapa): arredonda e pede sugestão de rua e bairro. */
  async function setPoint(lat: number, lng: number) {
    const p = { lat: roundCoord(lat), lng: roundCoord(lng) };
    setCoords(p);
    setPlaceMsg("");
    const s = await suggestReportPlace(p).catch(() => null);
    if (!s) return;
    if (s.outside) {
      setPlaceMsg("Esse ponto parece estar fora de Gravataí. Confira no mapa.");
      return;
    }
    const bits: string[] = [];
    if (s.street) {
      setLocationHint((h) => (h.trim() ? h : s.street!));
      bits.push(`rua sugerida: ${s.street}`);
    }
    if (s.neighborhood) {
      setNeighborhoodId((n) => n || s.neighborhood!.id);
      bits.push(`bairro ${s.neighborhood.name}`);
    }
    setPlaceMsg(
      bits.length
        ? `Encontramos ${bits.join(" e ")}. Confira e corrija se precisar.`
        : "Ponto marcado. Escreva a rua e um ponto de referência.",
    );
  }

  function locate() {
    if (!("geolocation" in navigator)) {
      setGeoMsg("Seu aparelho não informa a localização. Escreva a rua e um ponto de referência.");
      return;
    }
    setLocating(true);
    setGeoMsg("");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setLocating(false);
        // Arredonda já no aparelho (~100 m); o servidor arredonda de novo.
        setGeoMsg("Localização aproximada adicionada (cerca de 100 m de precisão).");
        void setPoint(p.coords.latitude, p.coords.longitude);
      },
      () => {
        setLocating(false);
        setGeoMsg("Não foi possível obter a localização. Você pode seguir só com o endereço.");
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 },
    );
  }

  function toggleVoice() {
    if (voice === "listening") {
      recRef.current?.stop();
      return;
    }
    const w = window as unknown as Record<string, new () => Recognition>;
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = "pt-BR";
    rec.interimResults = false;
    rec.continuous = false;
    rec.onresult = (ev) => {
      const text = Array.from(ev.results)
        .map((r) => r[0]?.transcript ?? "")
        .join(" ")
        .trim();
      if (text) setDescription((d) => (d ? `${d.trimEnd()} ${text}` : text).slice(0, 1500));
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    recRef.current = rec;
    setListening(true);
    rec.start();
  }

  function validate(s: number) {
    const errs: Record<string, string> = {};
    if (s === 1 && locationHint.trim().length < 5)
      errs.locationHint = "Escreva a rua e um ponto de referência (ao menos 5 letras).";
    if (s === 2) {
      if (!category) errs.category = "Escolha a categoria.";
      if (title.trim().length < 5) errs.title = "Título: escreva ao menos 5 caracteres.";
      if (description.trim().length < 20)
        errs.description = "Descrição: escreva ao menos 20 caracteres.";
    }
    setLocalErr(errs);
    return Object.keys(errs).length === 0;
  }

  function next() {
    if (validate(step)) setStep((s) => Math.min(3, s + 1));
  }

  const cat = categories.find((c) => c.slug === category);
  const nb = neighborhoods.find((n) => n.id === neighborhoodId);

  return (
    <form action={action} className="mx-auto max-w-2xl" data-sticky-actions noValidate>
      <ol className="mb-8 grid grid-cols-4 gap-2" aria-label="Etapas">
        {STEPS.map((label, i) => (
          <li key={label} aria-current={i === step ? "step" : undefined} className="space-y-2">
            <span
              aria-hidden="true"
              className={`block h-1.5 rounded-full transition-colors duration-300 ${i <= step ? "bg-foreground" : "bg-border"}`}
            />
            <span
              className={`block text-xs font-medium sm:text-sm ${i === step ? "text-foreground" : "text-muted-foreground"}`}
            >
              <span className="sr-only">Etapa {i + 1}: </span>
              {label}
            </span>
          </li>
        ))}
      </ol>

      {state.message && (
        <div
          role="alert"
          className="mb-6 space-y-3 rounded-2xl border border-danger/30 bg-danger/10 p-4 text-sm"
        >
          <p className="font-medium text-danger">{state.message}</p>
          {state.nearby && state.nearby.length > 0 && (
            <ul className="space-y-2">
              {state.nearby.map((n) => (
                <li key={n.url}>
                  <Link href={n.url} className="font-medium underline">
                    A {n.distance} m: {n.title}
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

      {/* Etapa 1: fotos */}
      <section hidden={step !== 0} aria-labelledby="etapa-1" className="space-y-5">
        <h2
          id="etapa-1"
          ref={step === 0 ? headingRef : undefined}
          tabIndex={-1}
          className="section-title outline-none"
        >
          Mostre o problema
        </h2>
        <p className="text-muted-foreground">
          Até {REPORT_MAX_PHOTOS} fotos. Não fotografe rostos nem placas de carro: a equipe confere
          antes de publicar, e as fotos são regravadas sem a localização e os dados do aparelho.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="press flex min-h-24 cursor-pointer flex-col items-center justify-center gap-2 rounded-[1.375rem] bg-primary p-4 text-center font-semibold text-primary-foreground focus-within:ring-2 focus-within:ring-ring">
            <Camera className="size-7" aria-hidden="true" />
            Tirar foto agora
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              capture="environment"
              className="sr-only"
              onChange={(ev) => {
                void addPhotos(ev.currentTarget.files);
                ev.currentTarget.value = "";
              }}
            />
          </label>
          <label className="press flex min-h-24 cursor-pointer flex-col items-center justify-center gap-2 rounded-[1.375rem] border border-border bg-surface p-4 text-center font-semibold focus-within:ring-2 focus-within:ring-ring">
            <ImagePlus className="size-7" aria-hidden="true" />
            Escolher da galeria
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              className="sr-only"
              aria-describedby={err.photos ? "photos-erro" : undefined}
              onChange={(ev) => {
                void addPhotos(ev.currentTarget.files);
                ev.currentTarget.value = "";
              }}
            />
          </label>
        </div>
        <input
          ref={fileRef}
          type="file"
          name="photos"
          multiple
          hidden
          tabIndex={-1}
          aria-hidden="true"
        />
        {processing && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
            <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Preparando as fotos…
          </p>
        )}
        <Err id="photos-erro" text={err.photos} />
        {photos.length > 0 && (
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5" aria-label="Fotos escolhidas">
            {photos.map((p, i) => (
              <li key={p.url} className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={p.url}
                  alt={`Foto ${i + 1} escolhida`}
                  className="aspect-square w-full rounded-2xl object-cover"
                />
                <button
                  type="button"
                  onClick={() => removePhoto(i)}
                  className="absolute right-1.5 top-1.5 grid size-9 place-items-center rounded-full bg-black/70 text-white"
                >
                  <X className="size-4" aria-hidden="true" />
                  <span className="sr-only">Remover foto {i + 1}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="text-sm text-muted-foreground">
          {photos.length}/{REPORT_MAX_PHOTOS} fotos. Sem foto também dá para registrar.
        </p>
      </section>

      {/* Etapa 2: local */}
      <section hidden={step !== 1} aria-labelledby="etapa-2" className="space-y-5">
        <h2
          id="etapa-2"
          ref={step === 1 ? headingRef : undefined}
          tabIndex={-1}
          className="section-title outline-none"
        >
          Onde fica?
        </h2>
        <Button
          type="button"
          size="lg"
          variant={coords ? "outline" : "primary"}
          onClick={locate}
          disabled={locating}
          className="h-auto min-h-14 w-full whitespace-normal py-3"
        >
          {locating ? (
            <Loader2 className="animate-spin" aria-hidden="true" />
          ) : coords ? (
            <Check aria-hidden="true" />
          ) : (
            <LocateFixed aria-hidden="true" />
          )}
          {coords ? "Localização adicionada · atualizar" : "Usar minha localização"}
        </Button>
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {geoMsg ||
            "O celular pede sua autorização. Guardamos só um ponto aproximado (cerca de 100 m)."}
        </p>
        <div className="space-y-2">
          <p className="text-sm font-medium">Ou toque no mapa para marcar o ponto</p>
          {step === 1 && (
            <LocationPicker value={coords} onPick={(p) => void setPoint(p.lat, p.lng)} />
          )}
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {placeMsg}
          </p>
        </div>
        <Err id="lat-erro" text={err.lat} />
        <input type="hidden" name="lat" value={coords?.lat ?? ""} />
        <input type="hidden" name="lng" value={coords?.lng ?? ""} />
        <div className="grid gap-2">
          <Label htmlFor="locationHint">Rua e ponto de referência</Label>
          <p id="locationHint-dica" className="text-sm text-muted-foreground">
            Ex.: Rua das Flores, em frente à escola. Não precisa do número da casa.
          </p>
          <input
            id="locationHint"
            name="locationHint"
            value={locationHint}
            onChange={(ev) => setLocationHint(ev.target.value)}
            maxLength={160}
            autoComplete="off"
            className={`${field} h-14`}
            aria-invalid={Boolean(err.locationHint)}
            aria-describedby={`locationHint-dica${err.locationHint ? " locationHint-erro" : ""}`}
          />
          <Err id="locationHint-erro" text={err.locationHint} />
        </div>
        {neighborhoods.length > 0 && (
          <div className="grid gap-2">
            <Label htmlFor="neighborhoodId">Bairro</Label>
            <select
              id="neighborhoodId"
              name="neighborhoodId"
              value={neighborhoodId}
              onChange={(ev) => setNeighborhoodId(ev.target.value)}
              className={`${field} h-14`}
              aria-invalid={Boolean(err.neighborhoodId)}
            >
              <option value="">Não sei / escolher depois</option>
              {neighborhoods.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.name}
                </option>
              ))}
            </select>
            <Err id="neighborhoodId-erro" text={err.neighborhoodId} />
          </div>
        )}
      </section>

      {/* Etapa 3: o problema */}
      <section hidden={step !== 2} aria-labelledby="etapa-3" className="space-y-6">
        <h2
          id="etapa-3"
          ref={step === 2 ? headingRef : undefined}
          tabIndex={-1}
          className="section-title outline-none"
        >
          Qual é o problema?
        </h2>
        <fieldset
          className="space-y-3"
          aria-describedby={err.category ? "category-erro" : undefined}
        >
          <legend className="mb-3 text-sm font-medium">Categoria</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {categories.map((c) => (
              <label
                key={c.slug}
                className={`press flex min-h-16 cursor-pointer items-center gap-3 rounded-2xl border p-3 text-sm font-medium transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring ${category === c.slug ? "border-foreground bg-muted" : "border-border bg-surface hover:bg-muted"}`}
              >
                <input
                  type="radio"
                  name="category"
                  value={c.slug}
                  checked={category === c.slug}
                  onChange={() => setCategory(c.slug)}
                  className="sr-only"
                />
                <CategoryIcon icon={c.icon} color={c.color} size="sm" />
                <span className="leading-tight">{c.name}</span>
              </label>
            ))}
          </div>
          <Err id="category-erro" text={err.category} />
        </fieldset>
        <div className="grid gap-2">
          <Label htmlFor="title">Título</Label>
          <p id="title-dica" className="text-sm text-muted-foreground">
            Uma frase curta. Ex.: Poste apagado na esquina da escola.
          </p>
          <input
            id="title"
            name="title"
            value={title}
            onChange={(ev) => setTitle(ev.target.value)}
            maxLength={90}
            className={`${field} h-14`}
            aria-invalid={Boolean(err.title)}
            aria-describedby={`title-dica${err.title ? " title-erro" : ""}`}
          />
          <Err id="title-erro" text={err.title} />
        </div>
        <div className="grid gap-2">
          <div className="flex items-end justify-between gap-2">
            <Label htmlFor="description">O que está acontecendo?</Label>
            {voice !== "unsupported" && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={toggleVoice}
                aria-pressed={voice === "listening"}
              >
                {voice === "listening" ? <MicOff aria-hidden="true" /> : <Mic aria-hidden="true" />}
                {voice === "listening" ? "Parar" : "Falar"}
              </Button>
            )}
          </div>
          <textarea
            id="description"
            name="description"
            rows={5}
            value={description}
            onChange={(ev) => setDescription(ev.target.value)}
            maxLength={1500}
            className={`${field} py-3`}
            aria-invalid={Boolean(err.description)}
            aria-describedby={`description-dica${err.description ? " description-erro" : ""}`}
          />
          <p id="description-dica" className="text-sm text-muted-foreground">
            Desde quando, o risco e quem é afetado. Não escreva nomes, telefones ou placas.
            {voice !== "unsupported" &&
              " Ao falar, o navegador pode usar um serviço do fabricante para transformar a voz em texto."}
          </p>
          <p className="sr-only" aria-live="polite">
            {voice === "listening" ? "Ouvindo. Fale agora." : ""}
          </p>
          <Err id="description-erro" text={err.description} />
        </div>
      </section>

      {/* Etapa 4: confirmar */}
      <section hidden={step !== 3} aria-labelledby="etapa-4" className="space-y-6">
        <h2
          id="etapa-4"
          ref={step === 3 ? headingRef : undefined}
          tabIndex={-1}
          className="section-title outline-none"
        >
          Confira e envie
        </h2>
        <dl className="divide-y divide-border rounded-[1.375rem] border border-border bg-surface">
          {[
            [
              0,
              "Fotos",
              photos.length
                ? `${photos.length} ${photos.length === 1 ? "foto" : "fotos"}`
                : "Sem foto",
            ],
            [
              1,
              "Local",
              [locationHint || "—", nb?.name, coords ? "com ponto no mapa" : null]
                .filter(Boolean)
                .join(" · "),
            ],
            [2, "Problema", [cat?.name ?? "—", title || null].filter(Boolean).join(": ")],
          ].map(([s, label, value]) => (
            <div key={label as string} className="flex items-start justify-between gap-3 p-4">
              <div className="min-w-0">
                <dt className="text-sm text-muted-foreground">{label}</dt>
                <dd className="mt-0.5 break-words font-medium">{value}</dd>
              </div>
              <button
                type="button"
                onClick={() => setStep(s as number)}
                className="min-h-11 shrink-0 rounded-full px-3 text-sm font-medium underline-offset-2 hover:underline"
              >
                Editar<span className="sr-only"> {label as string}</span>
              </button>
            </div>
          ))}
        </dl>
        {cat && (
          <div className="flex items-center gap-3 text-sm text-muted-foreground">
            <CategoryIcon icon={cat.icon} color={cat.color} size="sm" />
            {description.slice(0, 140)}
            {description.length > 140 ? "…" : ""}
          </div>
        )}
        <fieldset className="space-y-2">
          <legend className="mb-2 font-medium">Como você aparece no site?</legend>
          {[
            [false, User, "Com meu primeiro nome", "Os vizinhos veem quem registrou."],
            [
              true,
              EyeOff,
              "Anônimo no site",
              "Aparece “Morador anônimo”. A equipe ainda sabe quem enviou, para avisar você.",
            ],
          ].map(([value, Icon, label, hint]) => {
            const IconC = Icon as typeof User;
            const checked = anonymous === value;
            return (
              <label
                key={label as string}
                className={`flex min-h-16 cursor-pointer items-start gap-3 rounded-2xl border p-4 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring ${checked ? "border-foreground bg-muted" : "border-border bg-surface"}`}
              >
                <input
                  type="radio"
                  name="identity"
                  checked={checked}
                  onChange={() => setAnonymous(value as boolean)}
                  className="mt-1 size-4"
                />
                <IconC className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
                <span>
                  <span className="block font-medium">{label as string}</span>
                  <span className="text-sm text-muted-foreground">{hint as string}</span>
                </span>
              </label>
            );
          })}
          {anonymous && <input type="hidden" name="anonymous" value="1" />}
        </fieldset>
        {state.nearby && state.nearby.length > 0 && (
          <label className="flex min-h-11 items-start gap-3 rounded-2xl border border-border p-4 text-sm">
            <input type="checkbox" name="confirmNew" value="1" className="mt-0.5 size-4" />É outro
            problema: quero registrar mesmo assim
          </label>
        )}
        <p className="text-sm text-muted-foreground">
          Ao enviar, a equipe confere se não há dados pessoais, rostos ou placas e publica. Você
          recebe um protocolo e um aviso a cada mudança.
        </p>
      </section>

      <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 -mx-4 mt-8 flex gap-3 border-t border-border bg-background/95 px-4 py-3 backdrop-blur lg:static lg:mx-0 lg:border-0 lg:bg-transparent lg:px-0">
        {step > 0 && (
          <Button type="button" variant="outline" size="lg" onClick={() => setStep((s) => s - 1)}>
            <ArrowLeft aria-hidden="true" /> Voltar
          </Button>
        )}
        {step < 3 ? (
          <Button
            key="next"
            type="button"
            size="lg"
            onClick={next}
            disabled={processing}
            className="flex-1 sm:flex-none"
          >
            {step === 0 && photos.length === 0 ? "Seguir sem foto" : "Continuar"}
            <ArrowRight aria-hidden="true" />
          </Button>
        ) : (
          <Button
            key="submit"
            type="submit"
            size="lg"
            disabled={pending}
            className="flex-1 sm:flex-none"
          >
            {pending ? (
              <Loader2 className="animate-spin" aria-hidden="true" />
            ) : (
              <Send aria-hidden="true" />
            )}
            Enviar ocorrência
          </Button>
        )}
      </div>
    </form>
  );
}
