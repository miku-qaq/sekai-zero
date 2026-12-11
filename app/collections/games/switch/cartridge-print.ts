import type { Cartridge } from "@/content/cartridges";

export function printSurface(w: number, h: number) {
  const surface = document.createElement("canvas");
  surface.width = w;
  surface.height = h;
  const ctx = surface.getContext("2d");
  if (!ctx) throw Error("Canvas unavailable");
  return ctx;
}

export function frontPrint(card: Cartridge, image: HTMLImageElement) {
  const ctx = printSurface(896, 1280);
  ctx.fillStyle = "#121216";
  ctx.fillRect(0, 0, 896, 1280);
  ctx.fillStyle = "#e60012";
  ctx.fillRect(0, 0, 896, 280);
  ctx.drawImage(image, 0, 280, 896, 866);
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.font = "bold 57px monospace";
  ctx.fillText(card.code, 448, 1231, 827);
  ctx.translate(card.generation === 2 ? -63 : 0, 0);
  ctx.fillStyle = "#fff";
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.roundRect(177, 69, 57, 146, [42, 1, 1, 42]);
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(252, 63, 70, 158, [1, 45, 45, 1]);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(206, 106, 15, 0, 2 * Math.PI);
  ctx.fill();
  ctx.fillStyle = "#e60012";
  ctx.beginPath();
  ctx.arc(286, 151, 16, 0, 2 * Math.PI);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.font = "bold 54px Arial";
  ctx.letterSpacing = "8px";
  ctx.fillText("NINTENDO", 546, 121, 364);
  ctx.font = "bold 81px Arial";
  ctx.letterSpacing = "3px";
  ctx.fillText("SWITCH", 546, 205, 364);
  if (card.generation === 2) {
    ctx.font = "bold 177px Arial";
    ctx.fillText("2", 808, 207);
  }
  return ctx.canvas;
}
