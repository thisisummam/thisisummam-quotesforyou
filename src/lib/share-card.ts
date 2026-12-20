export const SHARE_URL = "https://thisisummam.vercel.app/quotesforyou/";

type ShareOptions = {
  quote: string;
  author?: string;
  theme: "dark" | "light";
  lang: "id" | "en";
};

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radii: [number, number, number, number],
) {
  const [tl, tr, br, bl] = radii;
  ctx.beginPath();
  ctx.moveTo(x + tl, y);
  ctx.lineTo(x + w - tr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + tr);
  ctx.lineTo(x + w, y + h - br);
  ctx.quadraticCurveTo(x + w, y + h, x + w - br, y + h);
  ctx.lineTo(x + bl, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - bl);
  ctx.lineTo(x, y + tl);
  ctx.quadraticCurveTo(x, y, x + tl, y);
  ctx.closePath();
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const paragraphs = text.split(/\r?\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (!words.length) {
      lines.push("");
      continue;
    }

    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }

  return lines;
}

function drawOrb(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
) {
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
  g.addColorStop(0, color);
  g.addColorStop(0.7, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();
}

export async function renderShareImage({ quote, author, theme }: ShareOptions): Promise<Blob> {
  if (typeof document !== "undefined" && "fonts" in document) {
    try {
      await document.fonts.ready;
    } catch {
      // Lanjut render dengan font fallback bila fonts API gagal.
    }
  }

  const width = 1080;
  const height = 1350;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable");

  const isLight = theme === "light";

  // 1. Background sesuai tema aktif
  ctx.fillStyle = isLight ? "#eef3fa" : "#000000";
  ctx.fillRect(0, 0, width, height);

  const bgTopLeft = ctx.createRadialGradient(
    width * 0.12,
    -height * 0.08,
    0,
    width * 0.12,
    -height * 0.08,
    920,
  );
  bgTopLeft.addColorStop(0, isLight ? "rgba(47, 116, 255, 0.22)" : "rgba(40, 110, 255, 0.28)");
  bgTopLeft.addColorStop(0.6, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = bgTopLeft;
  ctx.fillRect(0, 0, width, height);

  const bgTopRight = ctx.createRadialGradient(width, 0, 0, width, 0, 760);
  bgTopRight.addColorStop(0, isLight ? "rgba(80, 140, 230, 0.16)" : "rgba(18, 60, 170, 0.24)");
  bgTopRight.addColorStop(0.55, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = bgTopRight;
  ctx.fillRect(0, 0, width, height);

  // 2. Bokeh orbs lembut seperti tampilan saat amplop terbuka
  drawOrb(ctx, width * 0.14, height * 0.22, 210, "rgba(150, 190, 255, 0.48)");
  drawOrb(ctx, width * 0.88, height * 0.14, 240, "rgba(80, 140, 255, 0.36)");
  drawOrb(ctx, width * 0.2, height * 0.84, 170, "rgba(255, 214, 170, 0.28)");
  drawOrb(ctx, width * 0.84, height * 0.86, 230, "rgba(110, 160, 255, 0.34)");
  drawOrb(ctx, width * 0.5, height * 0.11, 110, "rgba(255, 255, 255, 0.24)");

  // 3. Header brand tampilan website
  ctx.textBaseline = "top";
  ctx.textAlign = "left";
  ctx.fillStyle = isLight ? "#0d1526" : "#ffffff";
  ctx.font = '700 48px "Inter", ui-sans-serif, system-ui, sans-serif';
  ctx.fillText("thisisummam", 72, 64);

  ctx.fillStyle = isLight ? "#3d4d66" : "#c5ccd8";
  ctx.font = '500 26px "Inter", ui-sans-serif, system-ui, sans-serif';
  ctx.fillText("Quotes for you", 72, 124);

  // 4. Hitung ukuran font & dimensi kartu kertas agar pas untuk kutipan pendek maupun panjang
  const cardWidth = 912;
  const padX = 76;
  const padTop = 92;
  const padBottom = 68;
  const maxTextWidth = cardWidth - padX * 2;
  const maxCardHeight = 960;

  let fontSize =
    quote.length > 700 ? 25 : quote.length > 320 ? 31 : quote.length > 140 ? 39 : 49;
  let lineHeight = Math.round(fontSize * 1.42);
  let lines: string[] = [];
  let cardHeight = 0;

  while (fontSize >= 20) {
    ctx.font = `500 ${fontSize}px "Fraunces", "Iowan Old Style", Palatino, Georgia, serif`;
    lineHeight = Math.round(fontSize * 1.42);
    lines = wrapLines(ctx, quote, maxTextWidth);
    const authorBlock = author ? 64 : 0;
    const markBlock = 78;
    cardHeight = padTop + markBlock + lines.length * lineHeight + authorBlock + padBottom;
    if (cardHeight <= maxCardHeight || fontSize === 20) break;
    fontSize -= 2;
  }

  const cardX = (width - cardWidth) / 2;
  const cardY = Math.max(210, (height - cardHeight) / 2 + 12);

  // 5. Kartu kertas krem dengan bayangan
  ctx.save();
  ctx.shadowColor = isLight ? "rgba(6, 16, 40, 0.22)" : "rgba(6, 16, 40, 0.55)";
  ctx.shadowBlur = 64;
  ctx.shadowOffsetY = 26;

  const paperGrad = ctx.createLinearGradient(cardX, cardY, cardX, cardY + cardHeight);
  paperGrad.addColorStop(0, "#f7f1e6");
  paperGrad.addColorStop(1, "#efe4d2");
  drawRoundedRect(ctx, cardX, cardY, cardWidth, cardHeight, [8, 34, 30, 10]);
  ctx.fillStyle = paperGrad;
  ctx.fill();
  ctx.restore();

  // Kilau tipis di bagian atas kartu
  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardWidth, cardHeight, [8, 34, 30, 10]);
  ctx.clip();
  const topSheen = ctx.createLinearGradient(cardX, cardY, cardX, cardY + cardHeight * 0.28);
  topSheen.addColorStop(0, "rgba(255, 255, 255, 0.68)");
  topSheen.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = topSheen;
  ctx.fillRect(cardX, cardY, cardWidth, cardHeight * 0.28);
  ctx.restore();

  // 6. Tanda kutip pembuka, teks kutipan, dan penulis
  ctx.fillStyle = "rgba(20, 53, 122, 0.22)";
  ctx.font = '500 128px "Fraunces", "Iowan Old Style", Palatino, Georgia, serif';
  ctx.fillText("“", cardX + padX - 8, cardY + padTop - 48);

  let textY = cardY + padTop + 68;
  ctx.fillStyle = "#1c2433";
  ctx.font = `500 ${fontSize}px "Fraunces", "Iowan Old Style", Palatino, Georgia, serif`;
  for (const line of lines) {
    if (textY + lineHeight > cardY + cardHeight - padBottom - (author ? 40 : 0)) break;
    ctx.fillText(line, cardX + padX, textY);
    textY += lineHeight;
  }

  if (author) {
    ctx.fillStyle = "#5c6b82";
    ctx.font = '600 26px "Inter", ui-sans-serif, system-ui, sans-serif';
    ctx.fillText(`— ${author}`, cardX + padX, cardY + cardHeight - padBottom - 26);
  }

  // 7. Alamat situs halus di bagian bawah
  ctx.textAlign = "center";
  ctx.fillStyle = isLight ? "rgba(21, 32, 51, 0.56)" : "rgba(197, 204, 216, 0.62)";
  ctx.font = '500 22px "Inter", ui-sans-serif, system-ui, sans-serif';
  ctx.fillText(SHARE_URL, width / 2, height - 74);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Failed to encode PNG"));
    }, "image/png");
  });
}

export async function shareQuoteCard(opts: ShareOptions): Promise<"shared" | "downloaded" | "cancelled"> {
  const caption =
    opts.lang === "id"
      ? `Temukan di ${SHARE_URL}`
      : `Find out on ${SHARE_URL}`;

  const blob = await renderShareImage(opts);
  const file = new File([blob], "thisisummam-quotesforyou.png", { type: "image/png" });

  // Prioritas: Native Share Sheet (membawa file gambar + caption langsung)
  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    const canShareFile =
      typeof navigator.canShare === "function" && navigator.canShare({ files: [file] });
    if (canShareFile) {
      try {
        await navigator.share({
          files: [file],
          text: caption,
        });
        return "shared";
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return "cancelled";
        }
        // Fallback ke download jika share gagal selain batal.
      }
    }
  }

  // Fallback desktop/browser tanpa Web Share Files: unduh PNG & salin caption
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "thisisummam-quotesforyou.png";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);

  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(caption);
    } catch {
      // Abaikan jika browser memblokir clipboard.
    }
  }

  return "downloaded";
}