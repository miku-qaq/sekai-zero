import { cartridgeCounts, cartridges, type Cartridge } from "@/content/cartridges";
import { sitePath } from "@/lib/site-path";
import { frontPrint, printSurface } from "./cartridge-print";

type Ink = CanvasRenderingContext2D;

const width = 1440;
const height = 2040;
const navy = "#28243d";
const rose = "#bb3157";

function star(ctx: Ink, x: number, y: number, radius: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(radius * 0.78, radius);
  ctx.beginPath();
  ctx.moveTo(0, -1);
  for (let i = 0; i < 4; i++) {
    ctx.quadraticCurveTo(0.08, -0.08, 1, 0);
    ctx.rotate(Math.PI / 2);
  }
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function paper(ctx: Ink, single: boolean) {
  const sky = ctx.createLinearGradient(0, 250, width, 1510);
  sky.addColorStop(0, "#b1f1e6");
  sky.addColorStop(0.47, "#e0d8fb");
  sky.addColorStop(1, "#ffbedd");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);
  const light = ctx.createRadialGradient(870, 680, 90, 770, 810, 1010);
  light.addColorStop(0, "#fffefb");
  light.addColorStop(1, "#fff9fd44");
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, width, height);

  // A translucent ticket with a perforated stub.
  ctx.beginPath();
  ctx.roundRect(48, 48, 1344, 1944, 68);
  ctx.strokeStyle = "#ffffffd9";
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = "#fffefaab";
  ctx.fillRect(48, 1616, 1344, 400);
  ctx.setLineDash([11, 13]);
  ctx.beginPath();
  ctx.moveTo(80, 1616);
  ctx.lineTo(1360, 1616);
  ctx.strokeStyle = "#59447245";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = navy;
  ctx.font = "italic bold 110px Georgia, serif";
  ctx.fillText("Mirena", 111, 206);
  star(ctx, 135 + ctx.measureText("Mirena").width, 126, 32, rose);
  ctx.textAlign = "right";
  ctx.font = "bold 40px monospace";
  ctx.fillText("SEKAI / 00", 1325, 180);
  ctx.textAlign = "left";
  if (single) {
    ctx.strokeStyle = "#ffffffd9";
    for (const radius of [674, 700]) {
      ctx.beginPath();
      ctx.ellipse(720, 918, radius, radius * 0.38, -0.49, 0, Math.PI * 2);
      ctx.stroke();
    }
    star(ctx, 200, 593, 70, "#ffffff");
    star(ctx, 259, 518, 25, "#8061b9");
    star(ctx, 1214, 1231, 60, "#ffffff");
    star(ctx, 1270, 1168, 22, rose);
  }
}

function drawCard(ctx: Ink, card: Cartridge, image: HTMLImageElement, size: number) {
  const red = card.generation === 2;
  const scale = size / 214;
  ctx.save();
  ctx.scale(scale, scale);
  ctx.translate(-107, -156);
  ctx.shadowBlur = 14 * scale;
  ctx.shadowOffsetX = 4 * scale;
  ctx.shadowOffsetY = 10 * scale;
  ctx.shadowColor = "#3e215652";
  ctx.beginPath();
  ctx.roundRect(3, 6, 214, 312, 21);
  ctx.fillStyle = red ? "#99111b" : "#0f0f15";
  ctx.fill();
  ctx.shadowColor = "transparent";
  const rim = ctx.createLinearGradient(15, 0, 180, 312);
  rim.addColorStop(0, red ? "#ff5554" : "#4b4a50");
  rim.addColorStop(0.32, red ? "#ee222a" : "#292931");
  rim.addColorStop(1, red ? "#d01d24" : "#1d1d24");
  ctx.beginPath();
  ctx.roundRect(0, 0, 214, 312, 21);
  ctx.fillStyle = rim;
  ctx.fill();
  ctx.strokeStyle = "#ffffff47";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = "#0005";
  ctx.beginPath();
  ctx.roundRect(68, 9, 78, 5, 3);
  ctx.moveTo(96, 289);
  ctx.lineTo(118, 289);
  ctx.lineTo(107, 299);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(16, 22, 182, 260, 10);
  ctx.clip();
  const label = frontPrint(card, image);
  ctx.drawImage(label, 16, 22, 182, 260);
  label.width = 0;
  ctx.restore();
}

function caption(ctx: Ink, card: Cartridge | null) {
  const title = card?.title ?? "Switch 卡带收藏";
  const subtitle = card
    ? [card.region, card.code].filter(Boolean).join("  ·  ")
    : `一代 ${cartridgeCounts[1]} 枚  ·  二代 ${cartridgeCounts[2]} 枚`;
  ctx.fillStyle = navy;
  ctx.font = 'bold 80px "PingFang SC", sans-serif';
  const fontSize = Math.min(80, (80 * 930) / ctx.measureText(title).width);
  ctx.font = `bold ${fontSize}px "PingFang SC", sans-serif`;
  ctx.fillText(title, 116, 1800);
  ctx.fillStyle = "#5f536e";
  ctx.font = "42px monospace";
  ctx.fillText(subtitle, 118, 1890);
  const count = card
    ? cartridges.findIndex((entry) => entry.id === card.id) + 1
    : cartridges.length;
  ctx.fillStyle = rose;
  ctx.textAlign = "right";
  ctx.font = "italic bold 151px Georgia, serif";
  ctx.fillText(String(count).padStart(2, "0"), 1318, 1845);
  ctx.font = "bold 33px monospace";
  ctx.fillText(card ? `/ ${cartridges.length}` : "枚", 1318, 1904);
}

export async function renderPoster(card: Cartridge | null, signal: AbortSignal) {
  const cards = card ? [card] : cartridges;
  const images = await Promise.all(
    cards.map(async (entry) => {
      const image = new Image();
      image.src = sitePath(entry.image);
      await image.decode();
      return image;
    }),
  );
  signal.throwIfAborted();
  const ctx = printSurface(width, height);
  ctx.imageSmoothingQuality = "high";
  paper(ctx, !!card);
  const rows = Math.ceil(cards.length / 5);
  const rowHeight = 1250 / rows;
  cards.forEach((entry, i) => {
    ctx.save();
    if (card) {
      ctx.translate(716, 906);
      ctx.rotate(-0.13);
      drawCard(ctx, entry, images[i], 712);
    } else {
      ctx.translate(218 + (i % 5) * 251, 296 + (Math.floor(i / 5) + 0.5) * rowHeight);
      drawCard(ctx, entry, images[i], Math.min(218, rowHeight * 0.57));
    }
    ctx.restore();
  });
  caption(ctx, card);
  return new Promise<Blob>((resolve, reject) => {
    ctx.canvas.toBlob((blob) => {
      ctx.canvas.width = 0;
      if (blob) resolve(blob);
      else reject(new Error("PNG export failed"));
    }, "image/png");
  });
}
