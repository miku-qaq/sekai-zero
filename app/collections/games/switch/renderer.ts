import {
  CanvasTexture,
  Color,
  DirectionalLight,
  ExtrudeGeometry,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  RepeatWrapping,
  Scene,
  Shape,
  SRGBColorSpace,
  WebGLRenderer,
} from "three";
import type { Cartridge } from "@/content/cartridges";
import { sitePath } from "@/lib/site-path";

export type CardRenderer = {
  position: (x: number, y: number, animate: boolean) => void;
  dispose: () => void;
};

function printSurface(w: number, h: number) {
  const surface = document.createElement("canvas");
  surface.width = w;
  surface.height = h;
  const ctx = surface.getContext("2d");
  if (!ctx) throw Error("Canvas unavailable");
  return ctx;
}

function frontPrint(card: Cartridge, image: HTMLImageElement) {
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

function backPrint(second: boolean) {
  const ctx = printSurface(960, 594);
  ctx.textAlign = "center";
  ctx.font = "bold 101px Arial";
  ctx.lineWidth = 13;
  ctx.shadowColor = "#000c";
  ctx.shadowBlur = 5;
  ctx.shadowOffsetY = -4;
  for (const light of [true, false]) {
    ctx.fillStyle = ctx.strokeStyle = light
      ? "#ffffff66"
      : second
        ? "#db252d"
        : "#303034";
    ctx.translate(0, light ? 4 : -4);
    ctx.beginPath();
    ctx.roundRect(153, 54, 654, 150, 79);
    ctx.stroke();
    ctx.fillText("Nintendo", 480, 164, 554);
    ctx.font = "bold 82px Arial";
    ctx.fillText(second ? "BEE-006" : "HAC-008", 263, 403);
    ctx.font = "bold 101px Arial";
    for (const x of [668, 887]) {
      ctx.beginPath();
      ctx.arc(x, 381, 111, Math.PI * 0.47, Math.PI * 1.53);
      ctx.lineWidth = 36;
      ctx.stroke();
    }
    ctx.fillRect(770, 363, 104, 36);
    ctx.lineWidth = 13;
  }
  return ctx.canvas;
}

function rounded(width: number, height: number, radius: number) {
  const shape = new Shape();
  const x = width / 2,
    y = height / 2;
  shape.moveTo(-x + radius, -y);
  shape.lineTo(x - radius, -y);
  shape.quadraticCurveTo(x, -y, x, -y + radius);
  shape.lineTo(x, y - radius);
  shape.quadraticCurveTo(x, y, x - radius, y);
  shape.lineTo(-x + radius, y);
  shape.quadraticCurveTo(-x, y, -x, y - radius);
  shape.lineTo(-x, -y + radius);
  shape.quadraticCurveTo(-x, -y, -x + radius, -y);
  return shape;
}

function makeCartridge(card: Cartridge, image: HTMLImageElement) {
  // Dimensions are in millimetres, with the print facing +Z.
  const root = new Group();
  const second = card.generation === 2;
  const grain = printSurface(128, 128);
  const pixels = grain.createImageData(128, 128);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const level = 236 + Math.floor(Math.random() * 20);
    pixels.data.set([level, level, level, 255], i);
  }
  grain.putImageData(pixels, 0, 0);
  const texture = new CanvasTexture(grain.canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(0.16, 0.16);
  const resin = new MeshStandardMaterial({
    map: texture,
    color: second ? 0xe6222b : 0x292a30,
    roughness: 0.55,
  });
  const shadow = new MeshStandardMaterial({
    color: second ? 0x9e1318 : 0x101015,
    roughness: 0.74,
  });
  const wafer = new MeshStandardMaterial({ color: 0x13251f, roughness: 0.83 });
  const glint = printSurface(64, 256);
  const bands = glint.createLinearGradient(0, 0, 32, 256);
  for (const [stop, color] of [
    [0, "#dba052"],
    [0.31, "#ffda8f"],
    [0.41, "#ffedbd"],
    [0.59, "#eabe6b"],
    [1, "#b47731"],
  ] as const)
    bands.addColorStop(stop, color);
  glint.fillStyle = bands;
  glint.fillRect(0, 0, 64, 256);
  const metal = new CanvasTexture(glint.canvas);
  metal.colorSpace = SRGBColorSpace;
  metal.wrapS = metal.wrapT = RepeatWrapping;
  metal.repeat.set(0.014, 0.052);
  metal.offset.set(0.5, 0.5);
  const gold = new MeshStandardMaterial({
    map: metal,
    roughness: 0.28,
    metalness: 0.21,
  });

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
    const geometry = new ExtrudeGeometry(rounded(w - 2 * bevel, h - 2 * bevel, r), {
      depth: d - 2 * bevel,
      bevelEnabled: true,
      bevelSize: bevel,
      bevelThickness: bevel,
      bevelSegments: 4,
      curveSegments: 8,
    });
    const mesh = new Mesh(geometry, material);
    mesh.position.set(x, y, z - d / 2 + bevel);
    root.add(mesh);
  }

  part(resin, 21.4, 31.2, 1.82, 0, 0, 0.74, 1.83, 0.24);
  part(shadow, 21.17, 30.97, 0.18, 0, 0, -0.18, 1.89, 0.04);
  part(resin, 21.3, 31.1, 0.39, 0, 0, -0.445, 1.83, 0.09);
  part(shadow, 18.6, 26.56, 0.08, 0, 0.37, 1.67, 1.12, 0.024);
  part(shadow, 7.1, 0.48, 0.08, 0, 14.15, 1.67, 0.16, 0.025);

  function decal(
    source: HTMLCanvasElement,
    w: number,
    h: number,
    y: number,
    z: number,
    r: number,
  ) {
    const map = new CanvasTexture(source);
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = 8;
    const mat = new MeshBasicMaterial({ map, transparent: z < 0 });
    const surface = new PlaneGeometry(w, h);
    if (z > 0) {
      const clipped = printSurface(source.width, source.height);
      clipped.beginPath();
      clipped.roundRect(0, 0, source.width, source.height, (r * source.width) / w);
      clipped.clip();
      clipped.drawImage(source, 0, 0);
      map.image = clipped.canvas;
      mat.alphaTest = 0.5;
    }
    const label = new Mesh(surface, mat);
    label.position.set(0, y, z);
    if (z < 0) label.rotation.y = Math.PI;
    root.add(label);
  }
  decal(frontPrint(card, image), 18.22, 26.16, 0.37, 1.72, 1);
  const mark = new Shape();
  mark.moveTo(-1.07, -13.65);
  mark.lineTo(1.07, -13.65);
  mark.lineTo(0, -14.72);
  const arrow = new Mesh(
    new ExtrudeGeometry(mark, { depth: 0.02, bevelEnabled: false }),
    shadow,
  );
  arrow.position.z = 1.652;
  root.add(arrow);

  // Two moulded halves, a recessed rear plaque and five isolated contact wells.
  part(resin, 21.3, 13.8, 1.03, 0, 8.65, -1.11, 1.48, 0.14);
  part(shadow, 18.65, 11.9, 0.09, 0, 8.24, -1.616, 0.8, 0.03);
  part(resin, 18.43, 11.7, 0.084, 0, 8.24, -1.632, 0.75, 0.023);
  part(shadow, 6.8, 0.38, 0.08, 0, 14.35, -1.64, 0.125, 0.021);
  decal(backPrint(second), 18.2, 11.3, 8.24, -1.687, 0);
  part(wafer, 17.7, 16.2, 0.18, 0, -6.65, -0.723, 0.12, 0.035);
  const left = -8.73;
  const pitch = 1.29;
  let edge = left;
  for (let slot = 0; slot < 5; slot++) {
    const lanes = slot === 4 ? 3 : 2;
    const width = lanes * pitch;
    for (let lane = 0; lane < lanes; lane++) {
      // The back is seen from -Z, so the wide contact group is at negative X.
      const x = -(edge + pitch * (lane + 0.5));
      const split = (slot < 4 && lane === 1) || (slot === 4 && lane === 0);
      if (split) {
        part(gold, 1.11, 4.46, 0.09, x, -4.24, -0.85, 0.046, 0.018);
        part(gold, 1.11, 4.56, 0.09, x, -10.45, -0.85, 0.046, 0.018);
      } else {
        part(
          gold,
          1.11,
          slot === 4 && lane === 1 ? 11.74 : 10.97,
          0.09,
          x,
          -7.48,
          -0.85,
          0.045,
          0.018,
        );
      }
    }
    edge += width;
    if (slot < 4) {
      part(resin, 0.79, 17.63, 1.03, -edge - 0.395, -6.76, -1.13, 0.12, 0.115);
      edge += 0.79;
    }
  }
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
  const key = new DirectionalLight(new Color(0xfff5e8), 2.12);
  key.position.set(-4, 7, 5);
  const rim = new DirectionalLight(new Color(0xe8f4ff), 2.35);
  rim.position.set(3, 5, -4);
  scene.add(model, new HemisphereLight(0xfffcff, 0xcad1e8, 1.68), key, rim);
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
      const materials = new Set<MeshBasicMaterial | MeshStandardMaterial>();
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
