/**
 * The shareable event poster: the event's photo on top and a SpinStrip-branded QR code (purple,
 * with the SpinStrip mark in the middle) that opens the event's public page. Drawn on a canvas at
 * 1080 × 1350 (the 4:5 portrait size Instagram and WhatsApp show uncropped).
 *
 * Event photos live on DigitalOcean Spaces, which answers with `Access-Control-Allow-Origin: *`,
 * so they can be drawn without tainting the canvas. If a photo can't load, the poster falls back
 * to a purple background so the QR code still downloads.
 */

export const BRAND_PURPLE = "#6932E2";
const BRAND_LILAC = "#9E76F8";
const INK = "#0F0F0F";
const MUTED = "#6B6B6B";

const W = 1080;
const H = 1350;
const PHOTO_H = 760;
const QR_SIZE = 400;
/** Size of the hole qrcode.react cuts in the middle of the code (`imageSettings`) for the mark. */
export const QR_RENDER_SIZE = QR_SIZE;
export const QR_LOGO_SIZE = 96;

export interface PosterEvent {
  name: string;
  /** Already-formatted "Sat 13 Dec 2026 · 7:00 pm". */
  when: string;
  /** "Ikeja, Lagos". */
  where: string;
  image?: string | null;
}

function loadImage(src: string, crossOrigin = false) {
  const image = new Image();
  if (crossOrigin) image.crossOrigin = "anonymous";
  image.src = src;
  return image.decode().then(() => image);
}

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Word-wraps `text` to `maxWidth`, keeping at most `maxLines` (the last one ends in "…" if cut). */
function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number) {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width <= maxWidth || !line) line = next;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  let last = kept[maxLines - 1];
  while (last && ctx.measureText(`${last}…`).width > maxWidth) last = last.slice(0, -1);
  kept[maxLines - 1] = `${last.trimEnd()}…`;
  return kept;
}

/** Draws `image` to fill the box, cropping the overflow (CSS `object-fit: cover`). */
function drawCover(ctx: CanvasRenderingContext2D, image: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const scale = Math.max(w / image.naturalWidth, h / image.naturalHeight);
  const sw = w / scale;
  const sh = h / scale;
  const sx = (image.naturalWidth - sw) / 2;
  const sy = (image.naturalHeight - sh) / 2;
  ctx.drawImage(image, sx, sy, sw, sh, x, y, w, h);
}

/** The on-screen QR `<svg>` as an image. Its centre `<image>` can't load inside an SVG image, so
 *  it's dropped here and the mark is drawn on the canvas instead. */
async function qrImage(svg: SVGSVGElement) {
  const copy = svg.cloneNode(true) as SVGSVGElement;
  copy.querySelectorAll("image").forEach((node) => node.remove());
  copy.setAttribute("width", String(QR_RENDER_SIZE));
  copy.setAttribute("height", String(QR_RENDER_SIZE));
  const markup = new XMLSerializer().serializeToString(copy);
  return loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`);
}

/** Renders the poster and resolves to a PNG blob. `qrSvg` is a `QRCodeSVG` rendered at QR_RENDER_SIZE. */
export async function renderEventPoster(event: PosterEvent, qrSvg: SVGSVGElement): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas isn't supported in this browser");

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);

  // Photo, or the brand gradient if there isn't one (or it won't load).
  const photo = event.image ? await loadImage(event.image, true).catch(() => null) : null;
  if (photo) drawCover(ctx, photo, 0, 0, W, PHOTO_H);
  else {
    const fill = ctx.createLinearGradient(0, 0, W, PHOTO_H);
    fill.addColorStop(0, BRAND_PURPLE);
    fill.addColorStop(1, BRAND_LILAC);
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, W, PHOTO_H);
  }

  // Shade the bottom of the photo so the title reads on any image.
  const shade = ctx.createLinearGradient(0, PHOTO_H * 0.4, 0, PHOTO_H);
  shade.addColorStop(0, "rgba(0,0,0,0)");
  shade.addColorStop(1, "rgba(0,0,0,0.78)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, PHOTO_H);

  // Title and date over the photo.
  const SIDE = 72;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.font = "800 68px system-ui, -apple-system, 'Segoe UI', sans-serif";
  const titleLines = wrap(ctx, event.name, W - SIDE * 2, 2);
  const TITLE_LH = 80;
  const lastTitleY = PHOTO_H - 64;
  const firstTitleY = lastTitleY - (titleLines.length - 1) * TITLE_LH;
  ctx.fillStyle = "#ffffff";
  titleLines.forEach((line, i) => ctx.fillText(line, SIDE, firstTitleY + i * TITLE_LH));

  ctx.font = "600 34px system-ui, -apple-system, 'Segoe UI', sans-serif";
  ctx.fillStyle = "rgba(255,255,255,0.88)";
  const meta = [event.when, event.where].filter(Boolean).join("  ·  ");
  ctx.fillText(wrap(ctx, meta, W - SIDE * 2, 1)[0] ?? "", SIDE, firstTitleY - TITLE_LH + 10);

  // QR code on a soft lilac card, with the SpinStrip mark in the middle.
  const qrX = SIDE + 20;
  const qrY = PHOTO_H + (H - PHOTO_H - QR_SIZE) / 2;
  ctx.fillStyle = "#F4EFFF";
  roundedRect(ctx, qrX - 28, qrY - 28, QR_SIZE + 56, QR_SIZE + 56, 40);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  roundedRect(ctx, qrX - 14, qrY - 14, QR_SIZE + 28, QR_SIZE + 28, 28);
  ctx.fill();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(await qrImage(qrSvg), qrX, qrY, QR_SIZE, QR_SIZE);
  ctx.imageSmoothingEnabled = true;

  const badge = QR_LOGO_SIZE - 12;
  const badgeX = qrX + (QR_SIZE - badge) / 2;
  const badgeY = qrY + (QR_SIZE - badge) / 2;
  ctx.fillStyle = BRAND_PURPLE;
  roundedRect(ctx, badgeX, badgeY, badge, badge, 22);
  ctx.fill();
  const mark = await loadImage("/logo-mark.svg").catch(() => null);
  if (mark) {
    const markH = badge * 0.62;
    const markW = markH * (15 / 24);
    ctx.drawImage(mark, badgeX + (badge - markW) / 2, badgeY + (badge - markH) / 2, markW, markH);
  }

  // Call to action beside the code, SpinStrip wordmark underneath.
  const textX = qrX + QR_SIZE + 72;
  const textW = W - textX - SIDE;
  ctx.fillStyle = BRAND_PURPLE;
  ctx.font = "800 54px system-ui, -apple-system, 'Segoe UI', sans-serif";
  const ctaLines = wrap(ctx, "Scan to get tickets", textW, 3);
  let y = qrY + 56;
  ctaLines.forEach((line) => {
    ctx.fillText(line, textX, y);
    y += 62;
  });

  ctx.fillStyle = MUTED;
  ctx.font = "500 28px system-ui, -apple-system, 'Segoe UI', sans-serif";
  wrap(ctx, "Point your phone camera at the code to see the event and buy tickets.", textW, 4).forEach((line) => {
    y += 4;
    ctx.fillText(line, textX, y);
    y += 36;
  });

  const wordmark = await loadImage("/logo.svg").catch(() => null);
  if (wordmark) {
    const wmW = Math.min(240, textW);
    const wmH = wmW * (42 / 137);
    ctx.drawImage(wordmark, textX, qrY + QR_SIZE - wmH, wmW, wmH);
  } else {
    ctx.fillStyle = INK;
    ctx.font = "800 44px system-ui, sans-serif";
    ctx.fillText("SpinStrip", textX, qrY + QR_SIZE);
  }

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("Couldn't create the image");
  return blob;
}

/** "summer-jam-2026-spinstrip.png" */
export const posterFileName = (eventName: string) =>
  `${eventName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "event"}-spinstrip.png`;
