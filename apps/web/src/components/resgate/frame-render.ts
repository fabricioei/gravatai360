import { coverPlacement, type RescueFormat, type RescueFrameTheme } from "@g360/shared";

/**
 * Desenho das molduras "Eu apoio" num <canvas>, inteiramente no aparelho da pessoa.
 * A foto nunca sai do navegador, a não ser que a pessoa autorize publicá-la no mural.
 */
export const RESCUE_COLORS = {
  red: "#c8102e",
  redDark: "#8f0b21",
  blue: "#0a2a66",
  blueDark: "#06183d",
  white: "#ffffff",
  ink: "#0b0d12",
};

export interface FrameSpec {
  phrase: string;
  tagline: string | null;
  theme: RescueFrameTheme | string;
}

export interface PhotoState {
  image: CanvasImageSource & { width: number; height: number };
  zoom: number;
  offset: { x: number; y: number };
}

const SITE_LABEL = "gravatai360.com.br/resgate-voluntario";

function palette(theme: string) {
  if (theme === "blue")
    return { band: RESCUE_COLORS.blue, text: "#fff", accent: RESCUE_COLORS.red };
  if (theme === "white")
    return { band: "#ffffff", text: RESCUE_COLORS.blue, accent: RESCUE_COLORS.red };
  return { band: RESCUE_COLORS.red, text: "#fff", accent: RESCUE_COLORS.blue };
}

function fontStack() {
  if (typeof document === "undefined") return "sans-serif";
  return getComputedStyle(document.body).fontFamily || "sans-serif";
}

/** Quebra o texto em linhas que caibam na largura, reduzindo a fonte até caber no número de linhas. */
function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
  start: number,
  min: number,
  weight = 800,
) {
  const family = fontStack();
  for (let size = start; size >= min; size -= 2) {
    ctx.font = `${weight} ${size}px ${family}`;
    const words = text.split(/\s+/);
    const lines: string[] = [];
    let line = "";
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (ctx.measureText(test).width <= maxWidth) line = test;
      else {
        if (line) lines.push(line);
        line = w;
      }
    }
    if (line) lines.push(line);
    const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
    if (lines.length <= maxLines && widest <= maxWidth) return { lines, size };
  }
  ctx.font = `${weight} ${min}px ${family}`;
  return { lines: [text], size: min };
}

function drawPhoto(
  ctx: CanvasRenderingContext2D,
  photo: PhotoState | null,
  box: { x: number; y: number; width: number; height: number },
  theme: string,
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(box.x, box.y, box.width, box.height);
  ctx.clip();
  if (photo) {
    const p = coverPlacement(photo.image, box, photo.zoom, photo.offset);
    ctx.drawImage(photo.image, box.x + p.x, box.y + p.y, p.width, p.height);
  } else {
    // Sem foto: fundo neutro com silhueta, só para a pessoa ver como fica.
    const g = ctx.createLinearGradient(0, box.y, 0, box.y + box.height);
    g.addColorStop(0, "#dfe4ec");
    g.addColorStop(1, "#c5ccd8");
    ctx.fillStyle = g;
    ctx.fillRect(box.x, box.y, box.width, box.height);
    ctx.fillStyle = theme === "blue" ? "#aab4c6" : "#b4bccb";
    const cx = box.x + box.width / 2;
    const r = Math.min(box.width, box.height) * 0.16;
    const cy = box.y + box.height * 0.42;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx, cy + r * 2.6, r * 2, r * 1.5, 0, Math.PI, 0);
    ctx.fill();
  }
  ctx.restore();
}

/** Cruz/pulso: pequeno símbolo de resgate desenhado à mão (sem imagem externa). */
function drawPulse(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, color: string) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(4, w * 0.06);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w * 0.3, y);
  ctx.lineTo(x + w * 0.4, y - w * 0.22);
  ctx.lineTo(x + w * 0.55, y + w * 0.22);
  ctx.lineTo(x + w * 0.65, y);
  ctx.lineTo(x + w, y);
  ctx.stroke();
  ctx.restore();
}

function drawBand(
  ctx: CanvasRenderingContext2D,
  frame: FrameSpec,
  area: { x: number; y: number; width: number; height: number },
  scale: number,
) {
  const c = palette(frame.theme);
  ctx.fillStyle = c.band;
  ctx.fillRect(area.x, area.y, area.width, area.height);
  // Fio de destaque no topo da faixa.
  ctx.fillStyle = c.accent;
  ctx.fillRect(area.x, area.y, area.width, Math.round(12 * scale));

  const pad = 64 * scale;
  const padY = 44 * scale;
  const maxW = area.width - pad * 2;
  const tagSize = Math.round(30 * scale);
  const footSize = Math.round(24 * scale);
  const extra = (frame.tagline ? tagSize * 1.5 : 0) + footSize * 2;
  // Maior fonte em que a frase cabe na largura e na altura que sobra na faixa.
  let phrase = fitText(ctx, frame.phrase.toUpperCase(), maxW, 3, 96 * scale, 34 * scale);
  while (
    phrase.size > 34 * scale &&
    phrase.lines.length * phrase.size * 1.02 + extra > area.height - padY * 2
  )
    phrase = fitText(ctx, frame.phrase.toUpperCase(), maxW, 3, phrase.size - 2, 34 * scale);
  const lineH = phrase.size * 1.02;
  const blockH = lineH * phrase.lines.length + extra;
  let y = area.y + Math.max(padY, (area.height - blockH) / 2) + phrase.size * 0.82;
  ctx.fillStyle = c.text;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.font = `800 ${phrase.size}px ${fontStack()}`;
  for (const l of phrase.lines) {
    ctx.fillText(l, area.x + pad, y);
    y += lineH;
  }
  y -= lineH - phrase.size * 0.2;
  if (frame.tagline) {
    y += tagSize * 1.3;
    ctx.font = `600 ${tagSize}px ${fontStack()}`;
    ctx.fillStyle = frame.theme === "white" ? RESCUE_COLORS.red : c.text;
    ctx.fillText(frame.tagline, area.x + pad, y);
  }
  y += footSize * 1.9;
  ctx.font = `500 ${footSize}px ${fontStack()}`;
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = c.text;
  ctx.fillText(SITE_LABEL, area.x + pad, y);
  ctx.globalAlpha = 1;
  drawPulse(ctx, area.x + area.width - pad - 120 * scale, y - footSize * 0.35, 120 * scale, c.text);
}

/** Texto acompanhando a borda do círculo (moldura de perfil). */
function arcText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  radius: number,
  size: number,
  color: string,
) {
  ctx.save();
  ctx.font = `800 ${size}px ${fontStack()}`;
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const chars = [...text];
  const widths = chars.map((ch) => ctx.measureText(ch).width + size * 0.06);
  const total = widths.reduce((a, b) => a + b, 0);
  const angleSpan = Math.min(total / radius, Math.PI * 1.5);
  const k = angleSpan / total;
  // Centralizado na parte de baixo do círculo, lido da esquerda para a direita.
  let angle = Math.PI / 2 + angleSpan / 2;
  for (let i = 0; i < chars.length; i++) {
    const a = angle - (widths[i]! * k) / 2;
    ctx.save();
    ctx.translate(cx + radius * Math.cos(a), cy + radius * Math.sin(a));
    ctx.rotate(a - Math.PI / 2);
    ctx.fillText(chars[i]!, 0, 0);
    ctx.restore();
    angle -= widths[i]! * k;
  }
  ctx.restore();
  return angleSpan;
}

export function renderFrame(
  canvas: HTMLCanvasElement,
  format: RescueFormat,
  frame: FrameSpec,
  photo: PhotoState | null,
  logos: CanvasImageSource[] = [],
) {
  const W = 1080;
  const H = format === "stories" ? 1920 : 1080;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.clearRect(0, 0, W, H);
  const c = palette(frame.theme);

  if (format === "perfil") {
    const cx = W / 2;
    const cy = H / 2;
    const R = W / 2;
    const ring = 118;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.clip();
    drawPhoto(ctx, photo, { x: 0, y: 0, width: W, height: H }, frame.theme);
    ctx.restore();
    // Anel com a frase na metade de baixo.
    const ringColor = frame.theme === "white" ? RESCUE_COLORS.blue : c.band;
    const textR = R - ring / 2;
    ctx.save();
    ctx.font = `800 52px ${fontStack()}`;
    const phrase = frame.phrase.toUpperCase();
    const span = Math.min((ctx.measureText(phrase).width * 1.08) / textR + 0.35, Math.PI * 1.6);
    ctx.beginPath();
    ctx.arc(cx, cy, R, Math.PI / 2 - span / 2, Math.PI / 2 + span / 2);
    ctx.arc(cx, cy, R - ring, Math.PI / 2 + span / 2, Math.PI / 2 - span / 2, true);
    ctx.closePath();
    ctx.fillStyle = ringColor;
    ctx.fill();
    ctx.restore();
    arcText(ctx, phrase, cx, cy, textR, phrase.length > 26 ? 40 : 52, "#ffffff");
    // Borda fina por fora.
    ctx.beginPath();
    ctx.arc(cx, cy, R - 6, 0, Math.PI * 2);
    ctx.lineWidth = 12;
    ctx.strokeStyle = frame.theme === "white" ? RESCUE_COLORS.red : ringColor;
    ctx.stroke();
    // Logos dos grupos nas laterais do círculo, como na moldura circular da GPSRS.
    if (logos[0]) logoDisc(ctx, logos[0], cx - R + ring / 2 + 46, cy + 40, 70);
    if (logos[1]) logoDisc(ctx, logos[1], cx + R - ring / 2 - 46, cy + 40, 70);
    return;
  }

  if (format === "stories") {
    const photoH = 1180;
    drawPhoto(ctx, photo, { x: 0, y: 0, width: W, height: photoH }, frame.theme);
    drawBand(ctx, frame, { x: 0, y: photoH, width: W, height: H - photoH }, 1.25);
    // Selo superior.
    tag(ctx, "#GravataíPelaVida", 64, 120, 34, c);
    logoPill(ctx, logos, W - 56, photoH - 40, 112);
    return;
  }

  const bandH = 360;
  drawPhoto(ctx, photo, { x: 0, y: 0, width: W, height: H - bandH }, frame.theme);
  drawBand(ctx, frame, { x: 0, y: H - bandH, width: W, height: bandH }, 1);
  tag(ctx, "#GravataíPelaVida", 48, 56, 28, c);
  logoPill(ctx, logos, W - 40, H - bandH - 32, 92);
}

/** Desenha o logo inteiro (sem cortar) dentro de uma caixa, centralizado. */
function drawContained(
  ctx: CanvasRenderingContext2D,
  img: CanvasImageSource,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const iw = (img as HTMLImageElement).naturalWidth || (img as ImageBitmap).width || w;
  const ih = (img as HTMLImageElement).naturalHeight || (img as ImageBitmap).height || h;
  const k = Math.min(w / iw, h / ih);
  const dw = iw * k;
  const dh = ih * k;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

/** Pílula branca com os logos dos grupos, ancorada pela borda direita (right) e de baixo (bottom). */
function logoPill(
  ctx: CanvasRenderingContext2D,
  logos: CanvasImageSource[],
  right: number,
  bottom: number,
  size: number,
) {
  if (!logos.length) return;
  const pad = size * 0.16;
  const gap = size * 0.18;
  const w = pad * 2 + logos.length * size + (logos.length - 1) * gap;
  const h = size + pad * 2;
  const x = right - w;
  const y = bottom - h;
  ctx.save();
  ctx.fillStyle = "#ffffff";
  ctx.shadowColor = "rgba(0,0,0,0.18)";
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 4;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, h / 2);
  ctx.fill();
  ctx.restore();
  logos.forEach((img, i) =>
    drawContained(ctx, img, x + pad + i * (size + gap), y + pad, size, size),
  );
}

/** Círculo branco com o logo dentro (moldura de perfil). */
function logoDisc(
  ctx: CanvasRenderingContext2D,
  img: CanvasImageSource,
  cx: number,
  cy: number,
  r: number,
) {
  ctx.save();
  ctx.fillStyle = "#ffffff";
  ctx.shadowColor = "rgba(0,0,0,0.2)";
  ctx.shadowBlur = 14;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  const inner = r * 1.5;
  drawContained(ctx, img, cx - inner / 2, cy - inner / 2, inner, inner);
}

function tag(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
  c: { band: string; text: string; accent: string },
) {
  ctx.save();
  ctx.font = `700 ${size}px ${fontStack()}`;
  const w = ctx.measureText(text).width + size * 1.4;
  const h = size * 1.9;
  ctx.fillStyle = c.band === "#ffffff" ? RESCUE_COLORS.red : c.band;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, h / 2);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.textBaseline = "middle";
  ctx.fillText(text, x + size * 0.7, y + h / 2 + 1);
  ctx.restore();
}
