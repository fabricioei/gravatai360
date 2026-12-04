"use client";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Camera, Download, ImagePlus, Lock, Minus, Plus, RotateCcw, Share2 } from "lucide-react";
import { Button, cn } from "@g360/ui";
import { RESCUE, RESCUE_FORMATS, RESCUE_INSTITUTIONS, type RescueFormat } from "@g360/shared";
import { countSupporter } from "@/app/resgate-voluntario/actions";
import { renderFrame, type FrameSpec, type PhotoState } from "./frame-render";
import { setMuralImage } from "./mural-image";

export interface StudioFrame extends FrameSpec {
  slug: string;
}

const DEVICE_KEY = "g360-resgate-aparelho";

const noop = () => () => {};
let shareFiles: boolean | null = null;
/** O menu de compartilhar do aparelho aceita arquivo de imagem? (calculado uma vez) */
function canShareFilesNow() {
  shareFiles ??=
    typeof navigator.canShare === "function" &&
    navigator.canShare({ files: [new File([""], "a.png", { type: "image/png" })] });
  return shareFiles;
}

function deviceId() {
  try {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = crypto.randomUUID().replace(/-/g, "");
      localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch {
    return null; // navegação privada sem armazenamento: não conta, mas funciona
  }
}

async function loadImage(file: File) {
  // createImageBitmap respeita a rotação da câmera (EXIF) nos navegadores atuais.
  if ("createImageBitmap" in window) {
    try {
      return await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {
      // cai no <img> abaixo
    }
  }
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.decoding = "async";
  img.src = url;
  await img.decode();
  return img;
}

/** Carrega os logos das instituições (mesma origem, então o canvas continua exportável). */
function loadLogos(): Promise<HTMLImageElement[]> {
  return Promise.all(
    RESCUE_INSTITUTIONS.map(
      (g) =>
        new Promise<HTMLImageElement | null>((resolve) => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.onerror = () => resolve(null);
          img.src = g.logo;
        }),
    ),
  ).then((list) => list.filter((i): i is HTMLImageElement => i !== null));
}

function canvasBlob(canvas: HTMLCanvasElement, type = "image/png", quality?: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
}

/**
 * "Criar minha foto de apoio": escolha a foto, ajuste (arrastar + zoom), escolha moldura e formato,
 * baixe ou compartilhe. Sem cadastro e sem envio da foto: tudo acontece no aparelho.
 */
export function FrameStudio({ frames, shareUrl }: { frames: StudioFrame[]; shareUrl: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const [frameSlug, setFrameSlug] = useState(frames[0]?.slug ?? "");
  const [format, setFormat] = useState<RescueFormat>("quadrado");
  const [photo, setPhoto] = useState<PhotoState | null>(null);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [logos, setLogos] = useState<HTMLImageElement[]>([]);
  const canShareFiles = useSyncExternalStore(noop, canShareFilesNow, () => false);
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const pinch = useRef<{ d: number; zoom: number } | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());

  const frame = frames.find((f) => f.slug === frameSlug) ?? frames[0];

  const draw = useCallback(() => {
    if (canvasRef.current && frame) renderFrame(canvasRef.current, format, frame, photo, logos);
  }, [format, frame, photo, logos]);

  useEffect(() => {
    let alive = true;
    void loadLogos().then((l) => alive && setLogos(l));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    draw();
    // Redesenha quando a fonte do site terminar de carregar (o canvas usa a mesma).
    void document.fonts?.ready.then(draw);
  }, [draw]);

  // Guarda a versão quadrada para o mural (só é enviada se a pessoa autorizar lá).
  useEffect(() => {
    if (!photo || !frame) {
      setMuralImage(null);
      return;
    }
    const c = document.createElement("canvas");
    renderFrame(c, "quadrado", frame, photo, logos);
    void canvasBlob(c, "image/jpeg", 0.9).then((b) => setMuralImage(b));
  }, [photo, frame, logos]);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setStatus("Escolha um arquivo de imagem.");
      return;
    }
    try {
      const image = await loadImage(file);
      setPhoto({ image, zoom: 1, offset: { x: 0, y: 0 } });
      setStatus("Foto carregada. Arraste para enquadrar e use o zoom.");
    } catch {
      setStatus("Não foi possível abrir esta foto. Tente outra.");
    }
  }

  function boxSize() {
    const el = canvasRef.current;
    if (!el) return { w: 1, h: 1 };
    const r = el.getBoundingClientRect();
    // Área da foto em pixels de tela (a faixa da moldura não conta).
    const ratio = format === "stories" ? 1180 / 1920 : format === "quadrado" ? 720 / 1080 : 1;
    return { w: r.width, h: r.height * ratio };
  }

  function onPointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!photo) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { d: Math.hypot(a!.x - b!.x, a!.y - b!.y), zoom: photo.zoom };
      drag.current = null;
    } else {
      drag.current = { x: e.clientX, y: e.clientY, ox: photo.offset.x, oy: photo.offset.y };
    }
  }
  function onPointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!photo || !pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch.current && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const d = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      const zoom = Math.min(4, Math.max(1, (pinch.current.zoom * d) / pinch.current.d));
      setPhoto({ ...photo, zoom });
      return;
    }
    if (!drag.current) return;
    const { w, h } = boxSize();
    setPhoto({
      ...photo,
      offset: {
        x: drag.current.ox + (e.clientX - drag.current.x) / w,
        y: drag.current.oy + (e.clientY - drag.current.y) / h,
      },
    });
  }
  function onPointerUp(e: React.PointerEvent<HTMLCanvasElement>) {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    if (pointers.current.size === 0) drag.current = null;
  }

  function setZoom(z: number) {
    if (photo) setPhoto({ ...photo, zoom: Math.min(4, Math.max(1, z)) });
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLCanvasElement>) {
    if (!photo) return;
    const step = 0.02;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const m = moves[e.key];
    if (m) {
      e.preventDefault();
      setPhoto({ ...photo, offset: { x: photo.offset.x + m[0], y: photo.offset.y + m[1] } });
    } else if (e.key === "+" || e.key === "=") setZoom(photo.zoom + 0.1);
    else if (e.key === "-") setZoom(photo.zoom - 0.1);
  }

  async function count() {
    const id = deviceId();
    if (id) await countSupporter({ deviceId: id, frame: frameSlug, format }).catch(() => null);
  }

  async function makeFile() {
    const c = canvasRef.current;
    if (!c) return null;
    draw();
    const blob = await canvasBlob(c);
    if (!blob) return null;
    return new File([blob], `gravatai-pela-vida-${format}.png`, { type: "image/png" });
  }

  async function download() {
    setBusy(true);
    try {
      const file = await makeFile();
      if (!file) return;
      const url = URL.createObjectURL(file);
      const a = document.createElement("a");
      a.href = url;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      setStatus("Imagem baixada. Agora é só publicar!");
      void count();
    } finally {
      setBusy(false);
    }
  }

  async function shareImage() {
    setBusy(true);
    try {
      const file = await makeFile();
      if (!file) return;
      const text = `${RESCUE.headline} Eu apoio o resgate voluntário. ${shareUrl}`;
      if (canShareFiles && navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], text, title: RESCUE.ogTitle });
          void count();
          return;
        } catch {
          return; // cancelado
        }
      }
      // Sem compartilhamento de arquivo: baixa a imagem e abre o WhatsApp com o texto.
      await download();
      window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
    } finally {
      setBusy(false);
    }
  }

  if (!frame) return null;
  const aspect = format === "stories" ? "aspect-[9/16]" : "aspect-square";

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-12">
      <div className="mx-auto w-full max-w-[30rem] lg:sticky lg:top-24 lg:self-start">
        <div
          className={cn(
            "relative mx-auto overflow-hidden bg-muted",
            format === "perfil" ? "rounded-full" : "rounded-[1.5rem]",
            format === "stories" ? "max-w-[18rem]" : "",
            aspect,
          )}
        >
          <canvas
            ref={canvasRef}
            role="img"
            aria-label={`Prévia da imagem: moldura "${frame.phrase}", formato ${RESCUE_FORMATS[format].label}${photo ? ", com a sua foto" : ", sem foto ainda"}.`}
            tabIndex={photo ? 0 : -1}
            onKeyDown={onKeyDown}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onWheel={(e) => photo && setZoom(photo.zoom - e.deltaY * 0.0015)}
            className={cn(
              "size-full touch-none select-none focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring",
              photo ? "cursor-grab active:cursor-grabbing" : "",
            )}
          />
        </div>
        {photo && (
          <p className="mt-3 text-center text-sm text-muted-foreground">
            Arraste a foto (ou use as setas do teclado) para enquadrar o rosto.
          </p>
        )}
      </div>

      <div className="space-y-8">
        <fieldset>
          <legend className="text-sm font-semibold">1. Escolha a foto</legend>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button type="button" onClick={() => fileRef.current?.click()}>
              <ImagePlus aria-hidden="true" /> {photo ? "Trocar foto" : "Escolher da galeria"}
            </Button>
            <Button type="button" variant="outline" onClick={() => cameraRef.current?.click()}>
              <Camera aria-hidden="true" /> Tirar selfie
            </Button>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="sr-only"
            tabIndex={-1}
            aria-label="Escolher foto da galeria"
            onChange={onFile}
          />
          <input
            ref={cameraRef}
            type="file"
            accept="image/*"
            capture="user"
            className="sr-only"
            tabIndex={-1}
            aria-label="Tirar selfie"
            onChange={onFile}
          />
          <p className="mt-3 flex items-start gap-2 text-sm text-muted-foreground">
            <Lock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            Sem cadastro. A imagem é montada no seu aparelho e a foto não é enviada a ninguém.
          </p>
        </fieldset>

        <fieldset disabled={!photo} className="disabled:opacity-60">
          <legend className="text-sm font-semibold">2. Ajuste</legend>
          <div className="mt-3 flex items-center gap-3">
            <Button
              type="button"
              size="icon"
              variant="outline"
              aria-label="Diminuir zoom"
              onClick={() => photo && setZoom(photo.zoom - 0.15)}
            >
              <Minus aria-hidden="true" />
            </Button>
            <label className="flex-1">
              <span className="sr-only">Zoom da foto</span>
              <input
                type="range"
                min={1}
                max={4}
                step={0.01}
                value={photo?.zoom ?? 1}
                onChange={(e) => setZoom(Number(e.target.value))}
                className="w-full accent-[#c8102e]"
              />
            </label>
            <Button
              type="button"
              size="icon"
              variant="outline"
              aria-label="Aumentar zoom"
              onClick={() => photo && setZoom(photo.zoom + 0.15)}
            >
              <Plus aria-hidden="true" />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label="Recentralizar foto"
              onClick={() => photo && setPhoto({ ...photo, zoom: 1, offset: { x: 0, y: 0 } })}
            >
              <RotateCcw aria-hidden="true" />
            </Button>
          </div>
        </fieldset>

        <fieldset>
          <legend className="text-sm font-semibold">3. Moldura</legend>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {frames.map((f) => (
              <label
                key={f.slug}
                className={cn(
                  "flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl border px-4 py-3 text-sm font-semibold leading-tight transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                  f.slug === frameSlug
                    ? "border-[#c8102e] bg-[#fdecee] text-[#8f0b21]"
                    : "border-border hover:border-foreground/30",
                )}
              >
                <input
                  type="radio"
                  name="moldura"
                  value={f.slug}
                  checked={f.slug === frameSlug}
                  onChange={() => setFrameSlug(f.slug)}
                  className="sr-only"
                />
                <span
                  aria-hidden="true"
                  className={cn(
                    "size-5 shrink-0 rounded-full border",
                    f.theme === "blue"
                      ? "bg-[#0a2a66]"
                      : f.theme === "white"
                        ? "border-[#0a2a66] bg-white"
                        : "bg-[#c8102e]",
                  )}
                />
                {f.phrase}
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="text-sm font-semibold">4. Formato</legend>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
            {(Object.keys(RESCUE_FORMATS) as RescueFormat[]).map((k) => (
              <label
                key={k}
                className={cn(
                  "cursor-pointer rounded-2xl border px-4 py-3 text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                  k === format
                    ? "border-foreground bg-foreground text-background"
                    : "border-border hover:border-foreground/30",
                )}
              >
                <input
                  type="radio"
                  name="formato"
                  value={k}
                  checked={k === format}
                  onChange={() => setFormat(k)}
                  className="sr-only"
                />
                <span className="block font-semibold">{RESCUE_FORMATS[k].label}</span>
                <span className="block text-xs opacity-80">{RESCUE_FORMATS[k].hint}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div>
          <p className="text-sm font-semibold">5. Baixe e compartilhe</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              type="button"
              size="lg"
              className="bg-[#c8102e] text-white hover:bg-[#a50d26]"
              onClick={download}
              disabled={busy}
            >
              <Download aria-hidden="true" /> Baixar imagem
            </Button>
            <Button type="button" size="lg" variant="outline" onClick={shareImage} disabled={busy}>
              <Share2 aria-hidden="true" /> {canShareFiles ? "Compartilhar" : "Enviar no WhatsApp"}
            </Button>
          </div>
          {!photo && (
            <p className="mt-3 text-sm text-muted-foreground">
              Dá para baixar sem foto, mas fica mais bonito com a sua.
            </p>
          )}
        </div>
        <p role="status" aria-live="polite" className="min-h-5 text-sm text-accent-strong">
          {status}
        </p>
      </div>
    </div>
  );
}
