import {
  CanvasTexture,
  DirectionalLight,
  ExtrudeGeometry,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  RepeatWrapping,
  Scene,
  Shape,
  SRGBColorSpace,
  WebGLRenderer,
} from "three";
import type { Cartridge } from "@/content/cartridges";
import { sitePath } from "@/lib/site-path";
import { frontPrint, printSurface } from "./cartridge-print";

export type CardRenderer = {
  position: (x: number, y: number, animate: boolean) => void;
  dispose: () => void;
};

function backPrint(second: boolean) {
  const ctx = printSurface(960, 594);
  ctx.fillStyle = "#f6f6f6";
  ctx.fillRect(0, 0, 960, 594);
  ctx.textAlign = "center";
  ctx.font = "bold 101px Arial";
  ctx.lineWidth = 13;
  ctx.fillStyle = ctx.strokeStyle = "#d5d5d5";
  ctx.shadowColor = "#0009";
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = -2;
  ctx.beginPath();
  ctx.roundRect(153, 54, 654, 150, 79);
  ctx.stroke();
  ctx.fillText("Nintendo", 480, 164, 554);
  ctx.font = "bold 82px Arial";
  ctx.fillText(second ? "BEE-006" : "HAC-008", 254, 403);
  for (const x of [640, 863]) {
    ctx.beginPath();
    ctx.arc(x, 381, 111, Math.PI * 0.47, Math.PI * 1.53);
    ctx.lineWidth = 36;
    ctx.stroke();
  }
  ctx.fillRect(747, 363, 104, 36);
  return ctx.canvas;
}

function rounded(
  width: number,
  height: number,
  radius: number,
  notch = 0,
  centerY = 0,
) {
  const shape = new Shape();
  const x = width / 2;
  const bottom = centerY - height / 2;
  const top = centerY + height / 2;
  shape.moveTo(-x + radius, bottom);
  shape.lineTo(x - radius, bottom);
  shape.quadraticCurveTo(x, bottom, x, bottom + radius);
  if (notch) {
    // The latch bites further into the rear half of the case.
    shape.lineTo(x, -11.44);
    shape.lineTo(x - notch, -11.28);
    shape.lineTo(x - notch, -8.08);
    shape.lineTo(x, -7.91);
  }
  shape.lineTo(x, top - radius);
  shape.quadraticCurveTo(x, top, x - radius, top);
  shape.lineTo(-x + radius, top);
  shape.quadraticCurveTo(-x, top, -x, top - radius);
  shape.lineTo(-x, bottom + radius);
  shape.quadraticCurveTo(-x, bottom, -x + radius, bottom);
  return shape;
}

function contactBoard() {
  const ctx = printSurface(708, 648);
  // In this view 40 pixels correspond to one millimetre of circuit board.
  ctx.scale(40, 40);
  const shade = ctx.createLinearGradient(0, 0, 0, 16.2);
  shade.addColorStop(0, "#060a0b");
  shade.addColorStop(0.22, "#1a312d");
  shade.addColorStop(0.8, "#10211d");
  shade.addColorStop(1, "#070e0c");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 17.7, 16.2);
  return ctx;
}

function drawTrace(board: CanvasRenderingContext2D, x: number, lane: number) {
  const start = 1 + lane * 0.49;
  board.strokeStyle = "#2f4942";
  board.lineWidth = 0.1;
  board.beginPath();
  board.moveTo(x, start);
  board.lineTo(x, 15.2);
  board.stroke();
  board.fillStyle = "#080e0b";
  for (const y of [start, 15.2]) {
    board.beginPath();
    board.arc(x, y, 0.14, 0, Math.PI * 2);
    board.fill();
    board.stroke();
  }
}

function makeCartridge(card: Cartridge, image: HTMLImageElement) {
  // Dimensions are in millimetres, with the print facing +Z.
  const root = new Group();
  const second = card.generation === 2;
  const grain = printSurface(128, 128);
  const pixels = grain.createImageData(128, 128);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const level = 210 + Math.floor(Math.random() * 46);
    pixels.data.set([level, level, level, 255], i);
  }
  grain.putImageData(pixels, 0, 0);
  const texture = new CanvasTexture(grain.canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(0.084, 0.084);
  const resin = new MeshStandardMaterial({
    map: texture,
    bumpMap: texture,
    bumpScale: 0.022,
    color: second ? 0xe7212b : 0x29292d,
    roughness: 0.49,
  });
  const shadow = new MeshStandardMaterial({
    color: second ? 0x9e1318 : 0x101015,
    roughness: 0.74,
  });
  const board = contactBoard();
  const glint = printSurface(128, 512);
  const bands = glint.createLinearGradient(0, 0, 48, 512);
  for (const [stop, color] of [
    [0, "#99651e"],
    [0.18, "#ffce74"],
    [0.38, "#fff7cd"],
    [0.44, "#ffdb83"],
    [0.67, "#d49742"],
    [0.92, "#ffdd86"],
    [1, "#99651e"],
  ] as const)
    bands.addColorStop(stop, color);
  glint.fillStyle = bands;
  glint.fillRect(0, 0, 128, 512);
  for (let x = 0; x < 128; x++) {
    glint.fillStyle = x % 3 ? "#fff1" : "#6c370019";
    glint.fillRect(x, 0, 1, 512);
  }
  const metal = new CanvasTexture(glint.canvas);
  metal.colorSpace = SRGBColorSpace;
  metal.wrapS = metal.wrapT = RepeatWrapping;
  metal.repeat.set(0.35, 0.078);
  metal.offset.set(0.5, 0.5);
  const gold = new MeshStandardMaterial({
    map: metal,
    roughness: 0.34,
    metalness: 0.24,
  });

  function mould(
    contour: Shape,
    material: MeshStandardMaterial,
    depth: number,
    bevel: number,
    x: number,
    y: number,
    z: number,
  ) {
    const geometry = new ExtrudeGeometry(contour, {
      depth: depth - 2 * bevel,
      bevelSize: bevel,
      bevelThickness: bevel,
      bevelSegments: bevel < 0.05 ? 2 : 5,
      curveSegments: bevel < 0.05 ? 4 : 10,
    });
    const mesh = new Mesh(geometry, material);
    mesh.position.set(x, y, z - depth / 2 + bevel);
    root.add(mesh);
  }
  function part(
    material: MeshStandardMaterial,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    r: number,
    bevel: number,
  ) {
    const shape = rounded(w - 2 * bevel, h - 2 * bevel, r);
    mould(shape, material, d, bevel, x, y, z);
  }

  // Cut the label well, insertion arrow and grip into the same front shell.
  const face = rounded(21.04, 30.84, 1.73, 0.72);
  const arrow = new Shape();
  arrow.moveTo(-1.53, -13.48);
  arrow.lineTo(1.53, -13.48);
  arrow.lineTo(0, -15.06);
  arrow.closePath();
  face.holes.push(
    rounded(18.88, 26.76, 1.27, 0, 0.37),
    rounded(7.58, 0.85, 0.39, 0, 14.48),
    arrow,
  );
  mould(face, resin, 1.82, 0.18, 0, 0, 0.74);
  mould(rounded(20.77, 30.56, 1.6, 0.78), shadow, 1.75, 0.04, 0, 0, 0.605);
  mould(rounded(21.12, 30.92, 1.74, 1.04), resin, 0.39, 0.09, 0, 0, -0.445);

  function decal(
    source: HTMLCanvasElement,
    w: number,
    h: number,
    y: number,
    z: number,
  ) {
    const map = new CanvasTexture(source);
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = 8;
    const mat = new MeshStandardMaterial({ map, roughness: 0.61 });
    if (z > 0) {
      // Let the ink retain its colour through oblique viewing angles.
      mat.color.setScalar(0.3);
      mat.emissive.setScalar(0.72);
      mat.emissiveMap = map;
      mat.alphaTest = 0.5;
      mat.roughness = 0.44;
    }
    const label = new Mesh(new PlaneGeometry(w, h), mat);
    label.position.set(0, y, z);
    if (z < 0) label.rotation.y = Math.PI;
    root.add(label);
    return mat;
  }

  const sticker = frontPrint(card, image);
  const ctx = sticker.getContext("2d")!;
  ctx.resetTransform();
  ctx.globalCompositeOperation = "destination-in";
  ctx.beginPath();
  ctx.roundRect(0, 0, sticker.width, sticker.height, 50);
  ctx.fill();
  decal(sticker, 18.21, 26.08, 0.37, 1.515);

  // Two moulded halves, a recessed rear plaque and five isolated contact wells.
  part(resin, 21.3, 13.8, 1.03, 0, 8.65, -1.11, 1.48, 0.14);
  part(shadow, 18.65, 11.9, 0.09, 0, 8.24, -1.616, 0.8, 0.03);
  part(resin, 18.43, 11.7, 0.084, 0, 8.24, -1.632, 0.75, 0.023);
  part(shadow, 6.8, 0.38, 0.08, 0, 14.35, -1.64, 0.125, 0.021);
  const relief = decal(backPrint(second), 17.8, 11.1, 8.24, -1.68);
  relief.color.copy(resin.color);
  relief.bumpMap = relief.map;
  relief.bumpScale = 1.8;
  relief.roughness = resin.roughness;
  part(shadow, 17.7, 16.2, 0.18, 0, -6.65, -0.723, 0.12, 0.035);
  function contact(x: number, y: number, length: number) {
    part(gold, 1.11, length, 0.12, x, y, -0.864, 0.058, 0.034);
  }
  const pitch = 1.29;
  let edge = -8.73;
  for (let slot = 0; slot < 5; slot++) {
    const lanes = slot === 4 ? 3 : 2;
    const width = lanes * pitch;
    for (let lane = 0; lane < lanes; lane++) {
      // The back is seen from -Z, so the wide contact group is at negative X.
      const x = -(edge + pitch * (lane + 0.5));
      const split = (slot < 4 && lane === 1) || (slot === 4 && lane === 0);
      drawTrace(board, 8.85 - x, lane);
      if (split) {
        contact(x, -4.24, 4.46);
        contact(x, -10.45, 4.56);
      } else {
        contact(x, -7.48, slot === 4 && lane === 1 ? 11.74 : 10.97);
      }
    }
    edge += width;
    if (slot < 4) {
      const center = 8.85 + edge + 0.395;
      const falloff = board.createLinearGradient(center - 0.9, 0, center + 0.9, 0);
      falloff.addColorStop(0, "#0000");
      falloff.addColorStop(0.5, "#000e");
      falloff.addColorStop(1, "#0000");
      board.fillStyle = falloff;
      board.fillRect(center - 0.9, 0, 1.8, 16.2);
      part(resin, 0.79, 17.63, 1.03, -edge - 0.395, -6.76, -1.13, 0.12, 0.115);
      edge += 0.79;
    }
  }
  decal(board.canvas, 17.66, 16.1, -6.65, -0.818);
  part(
    resin,
    1.92,
    second ? 15.66 : 17.51,
    1.03,
    -9.68,
    second ? -5.76 : -6.68,
    -1.12,
    0.39,
    0.16,
  );
  if (second) part(resin, 1.05, 2.6, 1.03, -9.2, -14.17, -1.12, 0.32, 0.16);
  part(resin, 1.91, 10.45, 1.03, 9.69, -2.7, -1.12, 0.32, 0.14);
  part(resin, 1.91, 3.94, 1.03, 9.69, -13.32, -1.12, 0.32, 0.14);
  part(resin, 0.64, 4.35, 0.96, 9.07, -9.63, -1.1, 0.19, 0.095);
  return root;
}

export async function createRenderer(
  canvas: HTMLCanvasElement,
  card: Cartridge,
): Promise<CardRenderer> {
  const image = new Image();
  image.src = sitePath(card.image);
  await image.decode();
  const renderer = new WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: "low-power",
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 3));
  const scene = new Scene();
  const camera = new PerspectiveCamera(29, 1, 0.5, 240);
  const model = makeCartridge(card, image);
  model.rotation.order = "YXZ";
  const key = new PointLight(0xfff3e5, 2050);
  key.position.set(-24, 22, 24);
  const fill = new PointLight(0xfaf8ff, 1280);
  fill.position.set(17, 16, -26);
  const rim = new DirectionalLight(0xe1eeff, 1.65);
  rim.position.set(4, 6, -2);
  scene.add(model, new HemisphereLight(0xfffcff, 0xcad1e8, 1.65), key, fill, rim);
  function draw() {
    renderer.render(scene, camera);
  }
  function resize() {
    const width = canvas.clientWidth,
      height = canvas.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.position.z = Math.max(75, 54 / camera.aspect);
    camera.updateProjectionMatrix();
    draw();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  let frame = 0;
  return {
    position(x, y, animate) {
      cancelAnimationFrame(frame);
      const startX = model.rotation.x,
        startY = model.rotation.y;
      const start = performance.now();
      const instant =
        !animate ||
        matchMedia("(prefers-reduced-motion: reduce)").matches ||
        document.documentElement.dataset.motion === "off";
      function step(now: number) {
        const t = instant ? 1 : Math.min(1, Math.max(0, now - start) / 460);
        const k = t * t * (3 - 2 * t);
        model.rotation.set(startX + (x - startX) * k, startY + (y - startY) * k, 0);
        draw();
        if (t < 1) frame = requestAnimationFrame(step);
      }
      step(start);
    },
    dispose() {
      observer.disconnect();
      cancelAnimationFrame(frame);
      const materials = new Set<MeshStandardMaterial>();
      model.traverse((child) => {
        if (child instanceof Mesh) {
          child.geometry.dispose();
          materials.add(child.material);
        }
      });
      for (const material of materials) {
        material.map?.dispose();
        material.dispose();
      }
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
