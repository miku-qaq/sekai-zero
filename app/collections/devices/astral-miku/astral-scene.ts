import {
  NeutralToneMapping,
  Box3,
  DirectionalLight,
  Euler,
  Group,
  HemisphereLight,
  Material,
  Mesh,
  PerspectiveCamera,
  PMREMGenerator,
  Quaternion,
  Scene,
  Texture,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

export type AstralView = "studio" | "front" | "back" | "rail" | "ports";
type ViewChange = (view: AstralView | "free") => void;

export interface AstralControls {
  preset(view: AstralView): void;
  zoom(factor: number): void;
  fans(active: boolean): void;
  dispose(): void;
}

// The artwork is upright when the card is turned over its long horizontal edge.
const poses: Record<AstralView, Quaternion> = {
  studio: new Quaternion().setFromEuler(new Euler(0.53, -0.52, 0.31, "XYZ")),
  front: new Quaternion(),
  back: new Quaternion().setFromEuler(new Euler(Math.PI, 0, 0)),
  rail: new Quaternion().setFromEuler(new Euler(Math.PI * 0.5, 0, 0)),
  ports: new Quaternion().setFromEuler(new Euler(0.06, Math.PI * 0.49, 0)),
};
const axisX = new Vector3(1, 0, 0);
const axisY = new Vector3(0, 1, 0);

function disposeModel(root: Group) {
  const geometrySet = new Set<Mesh["geometry"]>();
  const materialSet = new Set<Material>();
  const textureSet = new Set<Texture>();
  root.traverse((part) => {
    if (!(part instanceof Mesh)) return;
    geometrySet.add(part.geometry);
    for (const material of Array.isArray(part.material)
      ? part.material
      : [part.material]) {
      materialSet.add(material);
    }
  });
  for (const material of materialSet) {
    for (const value of Object.values(material)) {
      if (value instanceof Texture) textureSet.add(value);
    }
    material.dispose();
  }
  for (const texture of textureSet) {
    texture.dispose();
    if (
      typeof ImageBitmap !== "undefined" &&
      texture.source.data instanceof ImageBitmap
    ) {
      texture.source.data.close();
    }
  }
  for (const geometry of geometrySet) geometry.dispose();
}

export function mountAstralScene(
  canvas: HTMLCanvasElement,
  shadow: HTMLElement,
  modelUrl: string,
  onReady: () => void,
  onFail: () => void,
  onViewChange: ViewChange,
): AstralControls {
  const renderer = new WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: "low-power",
  });
  renderer.setClearColor(0, 0);
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 0.84;
  const scene = new Scene();
  const camera = new PerspectiveCamera(24, 1, 0.1, 64);
  const pivot = new Group();
  pivot.quaternion.copy(poses.studio);
  scene.add(pivot);
  const pmrem = new PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = pmrem.fromScene(room, 0.035);
  room.dispose();
  pmrem.dispose();
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.62;
  scene.environmentRotation.set(0.22, -1.15, 0);
  scene.add(new HemisphereLight(0xf8fcff, 0xb9c6ce, 0.22));
  const key = new DirectionalLight(0xfffaf4, 1.25);
  key.position.set(-3, 5, 4);
  const rim = new DirectionalLight(0xe2f7ff, 1.05);
  rim.position.set(2.7, 1.5, -3.4);
  scene.add(key, rim);

  const events = new AbortController();
  const eventOptions = { signal: events.signal };
  const points = new Map<number, Vector2>();
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const goal = pivot.quaternion.clone();
  const temp = new Quaternion();
  const corners: Vector3[] = [];
  const projected = new Vector3();
  let root: Group | null = null;
  let rotors: { node: Group["children"][number]; direction: number }[] = [];
  let targetZoom = 1,
    fitDistance = 5.5;
  let spinning = false,
    active = true,
    inView = true,
    frame = 0,
    lastTime = 0;
  let width = 1,
    height = 1;

  function invalidate() {
    if (active && root && inView && !document.hidden && !frame)
      frame = requestAnimationFrame(draw);
  }

  function draw(time: number) {
    frame = 0;
    if (!active || !root || document.hidden || !inView) return;
    const dt = Math.min(Math.max(time - lastTime, 8), 50) / 1000;
    lastTime = time;
    const staticMotion =
      reducedMotion.matches || document.documentElement.dataset.motion === "off";
    const blend = staticMotion ? 1 : 1 - Math.exp(-dt * 15);
    pivot.quaternion.slerp(goal, blend);
    const targetDistance = fitDistance / targetZoom;
    camera.position.z += (targetDistance - camera.position.z) * blend;
    camera.updateMatrixWorld();
    if (spinning) {
      for (const rotor of rotors) rotor.node.rotation.z += dt * 3.1 * rotor.direction;
    }
    // Place a diffuse studio shadow under the projected, rotating object.
    let left = Infinity,
      right = -Infinity,
      bottom = Infinity;
    for (const corner of corners) {
      projected.copy(corner).applyQuaternion(pivot.quaternion).project(camera);
      left = Math.min(left, projected.x);
      right = Math.max(right, projected.x);
      bottom = Math.min(bottom, projected.y);
    }
    shadow.style.left = (left + right + 2) * 25 + "%";
    shadow.style.top = Math.min((1 - bottom) * 50 + 3, 97) + "%";
    shadow.style.width = Math.min((right - left) * 39, 108) + "%";
    renderer.render(scene, camera);
    if (
      spinning ||
      pivot.quaternion.angleTo(goal) > 0.0003 ||
      Math.abs(targetDistance - camera.position.z) > 0.0003
    ) {
      invalidate();
    }
  }

  function fitView() {
    const tangent = Math.tan((camera.fov * Math.PI) / 360);
    // For each corner, solve the perspective projection for a comfortable margin.
    // Narrow end views need to allow for the full length towards the camera.
    fitDistance = 0;
    for (const corner of corners) {
      projected.copy(corner).applyQuaternion(goal);
      const horizontal = Math.abs(projected.x) / (tangent * camera.aspect * 0.89);
      const vertical = Math.abs(projected.y) / (tangent * 0.87);
      fitDistance = Math.max(fitDistance, projected.z + Math.max(horizontal, vertical));
    }
  }

  function resize() {
    const box = canvas.getBoundingClientRect();
    width = Math.max(box.width, 1);
    height = Math.max(box.height, 1);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    if (corners.length) fitView();
    camera.updateProjectionMatrix();
    invalidate();
  }

  function setZoom(factor: number) {
    targetZoom = Math.max(0.72, Math.min(2.65, targetZoom * factor));
    invalidate();
  }

  function preset(view: AstralView) {
    goal.copy(poses[view]);
    fitView();
    targetZoom = 1;
    onViewChange(view);
    invalidate();
  }

  function rotate(dx: number, dy: number) {
    goal.premultiply(temp.setFromAxisAngle(axisY, dx));
    goal.premultiply(temp.setFromAxisAngle(axisX, dy)).normalize();
    onViewChange("free");
    invalidate();
  }

  function pinchSpan() {
    const [a, b] = points.values();
    return a && b ? a.distanceTo(b) : 0;
  }

  canvas.addEventListener(
    "pointerdown",
    (event) => {
      if (!root || (event.pointerType === "mouse" && event.button !== 0)) return;
      canvas.focus({ preventScroll: true });
      canvas.setPointerCapture(event.pointerId);
      points.set(event.pointerId, new Vector2(event.clientX, event.clientY));
    },
    eventOptions,
  );
  canvas.addEventListener(
    "pointermove",
    (event) => {
      const prior = points.get(event.pointerId);
      if (!prior) return;
      const oldSpan = pinchSpan();
      const dx = event.clientX - prior.x,
        dy = event.clientY - prior.y;
      prior.set(event.clientX, event.clientY);
      if (points.size === 2) {
        const span = pinchSpan();
        if (oldSpan > 1 && span > 1) setZoom(span / oldSpan);
      } else if (points.size === 1 && (dx || dy)) {
        const scale = 3.25 / Math.min(width, height);
        rotate(dx * scale, dy * scale);
      }
    },
    eventOptions,
  );
  canvas.addEventListener(
    "lostpointercapture",
    (event) => points.delete(event.pointerId),
    eventOptions,
  );
  canvas.addEventListener(
    "wheel",
    (event) => {
      if (!root) return;
      event.preventDefault();
      const delta =
        event.deltaY *
        (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? height : 1);
      setZoom(Math.exp(-Math.max(-120, Math.min(120, delta)) * 0.0017));
    },
    { passive: false, ...eventOptions },
  );
  canvas.addEventListener(
    "keydown",
    (event) => {
      if (!root || event.altKey || event.ctrlKey || event.metaKey) return;
      switch (event.key) {
        case "ArrowLeft":
          rotate(-0.16, 0);
          break;
        case "ArrowRight":
          rotate(0.16, 0);
          break;
        case "ArrowUp":
          rotate(0, -0.16);
          break;
        case "ArrowDown":
          rotate(0, 0.16);
          break;
        case "+":
        case "=":
          setZoom(1.2);
          break;
        case "-":
          setZoom(1 / 1.2);
          break;
        case "Home":
          preset("studio");
          break;
        default:
          return;
      }
      event.preventDefault();
    },
    eventOptions,
  );

  const sizing = new ResizeObserver(resize);
  sizing.observe(canvas);
  const visibility = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    if (inView) invalidate();
  });
  visibility.observe(canvas);
  document.addEventListener("visibilitychange", invalidate, eventOptions);
  canvas.addEventListener(
    "webglcontextlost",
    (event) => {
      event.preventDefault();
      onFail();
      dispose();
    },
    eventOptions,
  );
  resize();

  async function load() {
    const response = await fetch(modelUrl, { signal: events.signal });
    if (!response.ok) throw new Error("GPU model unavailable");
    const gltf = await new GLTFLoader().parseAsync(
      await response.arrayBuffer(),
      modelUrl.slice(0, modelUrl.lastIndexOf("/") + 1),
    );
    if (!active) {
      disposeModel(gltf.scene);
      return;
    }
    root = gltf.scene;
    const bounds = new Box3().setFromObject(root);
    const width = bounds.max.x - bounds.min.x;
    if (!Number.isFinite(width) || width <= 0) throw new Error("Empty GPU model");
    root.scale.multiplyScalar(3.576 / width);
    bounds.setFromObject(root);
    const center = bounds.getCenter(new Vector3());
    root.position.sub(center);
    pivot.add(root);
    for (const x of [bounds.min.x, bounds.max.x])
      for (const y of [bounds.min.y, bounds.max.y])
        for (const z of [bounds.min.z, bounds.max.z]) {
          corners.push(new Vector3(x, y, z).sub(center));
        }
    rotors = [
      "rotor-front-left",
      "rotor-front-center",
      "rotor-front-right",
      "rotor-rear",
    ].flatMap((name, index) => {
      const node = root?.getObjectByName(name);
      return node ? [{ node, direction: index === 1 || index === 3 ? -1 : 1 }] : [];
    });
    // Draw the first successful frame before replacing the static poster.
    fitView();
    camera.position.z = fitDistance;
    draw(performance.now());
    onReady();
  }
  function dispose() {
    if (!active) return;
    active = false;
    events.abort();
    cancelAnimationFrame(frame);
    sizing.disconnect();
    visibility.disconnect();
    if (root) disposeModel(root);
    environment.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }
  void load().catch(() => {
    if (active) {
      onFail();
      dispose();
    }
  });
  return {
    preset,
    zoom: setZoom,
    fans(value) {
      spinning = value;
      invalidate();
    },
    dispose,
  };
}
