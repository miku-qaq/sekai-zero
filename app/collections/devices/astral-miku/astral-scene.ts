import {
  NeutralToneMapping,
  Box3,
  DirectionalLight,
  Euler,
  Group,
  HemisphereLight,
  Material,
  Mesh,
  PCFShadowMap,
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

import { loadFanAssembly } from "./fan-assembly";
import { loadControllerTriggers } from "./controller-triggers";
import type { TriggerLabels, TriggerSide, TriggerView } from "./controller-triggers";

export type AstralView = "studio" | "front" | "back" | "rail" | "ports";
export type AstralSelection = AstralView | "artwork" | "fans" | "triggers" | "free";
type ViewChange = (view: AstralSelection) => void;

type Coordinates = [number, number, number];
type ArtworkTarget = {
  node: string;
  angles: Coordinates;
  // Fractions of the named part's local exhibition bounds occupied by the print.
  from?: Coordinates;
  to?: Coordinates;
};

const artworkTargets: ArtworkTarget[] = [
  { node: "Portrait_face", angles: [0, 0, 0] },
  {
    node: "Raised_RO_Ji_and_Miku_IO_shroud",
    angles: [0.035, 0.07, 0],
    from: [0, 0.45, 1],
    to: [1, 1, 1],
  },
  {
    node: "Duo_power_bay_screen_print",
    angles: [0, Math.PI / 2, 0],
    from: [0, 0, 0.46],
  },
  {
    node: "RO_Ji_and_Hatsune_Miku_pixel_display",
    angles: [0, 0, 0],
    from: [0.23, 0, 0],
    to: [0.77, 1, 1],
  },
  {
    node: "Curved_667-inch_AMOLED",
    angles: [0.025, -0.18, 0],
    from: [0, 0, 0.62],
  },
  {
    node: "China-edition_RO-Ji_and_Miku_pixel_portraits",
    angles: [0, 0, Math.PI / 2],
  },
];

function boxCorners(bounds: Box3): Vector3[] {
  const result = [];
  for (const x of [bounds.min.x, bounds.max.x])
    for (const y of [bounds.min.y, bounds.max.y])
      for (const z of [bounds.min.z, bounds.max.z]) result.push(new Vector3(x, y, z));
  return result;
}

// Sample the sculpt itself. The empty corners of a box around twin tails or a
// wide costume otherwise put the studio shadow visibly below the feet.
function sampleSilhouette(root: Group): Vector3[] {
  const meshes: Mesh[] = [];
  let vertices = 0;
  root.traverse((part) => {
    if (part instanceof Mesh && part.geometry.attributes.position) {
      meshes.push(part);
      vertices += part.geometry.attributes.position.count;
    }
  });
  const stride = Math.max(1, Math.ceil(vertices / 2000));
  const points: Vector3[] = [];
  for (const mesh of meshes) {
    const positions = mesh.geometry.attributes.position;
    for (let i = 0; i < positions.count; i += stride) {
      points.push(
        new Vector3().fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld),
      );
    }
  }
  return points;
}

function findArtwork(root: Group) {
  for (const target of artworkTargets) {
    const part = root.getObjectByName(target.node);
    if (!part) continue;
    const bounds = new Box3().setFromObject(part);
    const size = bounds.getSize(new Vector3());
    const corner = (fraction: Coordinates) =>
      new Vector3(...fraction).multiply(size).add(bounds.min);
    const print = new Box3(
      corner(target.from ?? [0, 0, 0]),
      corner(target.to ?? [1, 1, 1]),
    );
    if (target.node === "Portrait_face")
      print.expandByVector(size.multiplyScalar(0.12));
    return {
      center: print.getCenter(new Vector3()),
      corners: boxCorners(print),
      pose: new Quaternion().setFromEuler(new Euler(...target.angles)),
    };
  }
}

export interface AstralControls {
  preset(view: AstralView): void;
  showArtwork(): void;
  showFans(label?: string): void;
  showTriggers(side?: TriggerView): void;
  pressTrigger(side: TriggerSide, down: boolean): void;
  slowFans(slow: boolean): void;
  zoom(factor: number): void;
  fans(active: boolean): void;
  lenticular(roji: boolean): void;
  dispose(): void;
}

// The artwork is upright when the card is turned over its long horizontal edge.
const cardPoses: Record<AstralView, Quaternion> = {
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
  root.traverse((part) => {
    if (!(part instanceof Mesh)) return;
    geometrySet.add(part.geometry);
    for (const material of Array.isArray(part.material)
      ? part.material
      : [part.material]) {
      materialSet.add(material);
    }
  });
  disposeMaterials(materialSet);
  for (const geometry of geometrySet) geometry.dispose();
}

function disposeMaterials(materialSet: Set<Material>) {
  const textureSet = new Set<Texture>();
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
}

export function mountAstralScene(
  canvas: HTMLCanvasElement,
  shadow: HTMLElement,
  modelUrl: string,
  onReady: (features: {
    hasArtwork: boolean;
    fanCount: number;
    fanLabels: string[];
    triggerLabels?: TriggerLabels;
  }) => void,
  onPlaybackChange: (spinning: boolean) => void,
  onFail: () => void,
  onViewChange: ViewChange,
  isCard: boolean,
  angles?: readonly [number, number, number],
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
  const gl = renderer.getContext();
  const maxBuffer = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) as number;
  const viewport = gl.getParameter(gl.MAX_VIEWPORT_DIMS) as Int32Array;
  const maxWidth = Math.min(maxBuffer, viewport[0]);
  const maxHeight = Math.min(maxBuffer, viewport[1]);
  const printAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const scene = new Scene();
  const camera = new PerspectiveCamera(24, 1, 0.1, 64);
  const poses = isCard
    ? cardPoses
    : {
        studio: new Quaternion().setFromEuler(
          new Euler(...(angles ?? ([0.14, -0.37, 0] as const))),
        ),
        front: new Quaternion(),
        back: new Quaternion().setFromEuler(new Euler(0, Math.PI, 0)),
        rail: new Quaternion().setFromEuler(new Euler(Math.PI / 2, 0, 0)),
        ports: new Quaternion().setFromEuler(new Euler(0, -Math.PI / 2, 0)),
      };
  const initialView = isCard ? "back" : "studio";
  const pivot = new Group();
  pivot.quaternion.copy(poses[initialView]);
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
  const keyOffset = new Vector3(-3, 5, 4);
  key.position.copy(keyOffset);
  const rim = new DirectionalLight(0xe2f7ff, 1.05);
  rim.position.set(2.7, 1.5, -3.4);
  scene.add(key, key.target, rim);

  const events = new AbortController();
  const eventOptions = { signal: events.signal };
  const points = new Map<number, Vector2>();
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const goal = pivot.quaternion.clone();
  const temp = new Quaternion();
  let silhouette: Vector3[] = [];
  let artwork: ReturnType<typeof findArtwork>;
  let fanAssembly: ReturnType<typeof loadFanAssembly>;
  let triggers: ReturnType<typeof loadControllerTriggers>;
  let inspectingFans = false;
  let detail: ReturnType<typeof findArtwork>;
  const aim = new Vector3();
  const orbitCenter = new Vector3();
  const projected = new Vector3();
  let root: Group | null = null;
  let optical:
    { mesh: Mesh; base: Material | Material[]; alternate: Material } | undefined;
  let manualPlayback: boolean | undefined;
  let targetZoom = 1,
    fitDistance = 5.5;
  let spinning = false,
    active = true,
    inView = true,
    frame = 0,
    lastTime = 0;
  let width = 1,
    height = 1;

  function wantsStillness() {
    return reducedMotion.matches || document.documentElement.dataset.motion === "off";
  }

  function playFans(value: boolean) {
    if (!fanAssembly) return;
    spinning = value;
    lastTime = 0;
    onPlaybackChange(value);
    invalidate();
  }

  function applyMotionPreference() {
    playFans(!wantsStillness() && manualPlayback !== false);
  }

  function invalidate() {
    if (active && root && inView && !document.hidden && !frame)
      frame = requestAnimationFrame(draw);
  }

  function sizeDrawingBuffer(moving: boolean) {
    const density = window.devicePixelRatio || 1;
    // Supersample resting views even on a 1× display. Bound the multisampled
    // color/depth buffers by their area, including when a large screen is zoomed.
    const preferred = moving
      ? Math.min(3, Math.max(1.35, density))
      : Math.min(3.5, Math.max(1.75, density + 0.4));
    const pixelBudget = moving ? 2_700_000 : 3200 * 1800;
    const ratio = Math.min(
      preferred,
      Math.sqrt(pixelBudget / (width * height)),
      maxWidth / width,
      maxHeight / height,
    );
    if (
      renderer.getPixelRatio() !== ratio ||
      canvas.width !== Math.floor(width * ratio) ||
      canvas.height !== Math.floor(height * ratio)
    ) {
      renderer.setDrawingBufferSize(width, height, ratio);
    }
  }

  function draw(time: number) {
    frame = 0;
    if (!active || !root || document.hidden || !inView) return;
    const dt = lastTime ? Math.min(Math.max(time - lastTime, 0), 200) / 1000 : 0;
    lastTime = time;
    const still = wantsStillness();
    const blend = still ? 1 : 1 - Math.exp(-dt * 15);
    pivot.quaternion.slerp(goal, blend);
    orbitCenter.lerp(aim, blend);
    pivot.position.copy(orbitCenter).applyQuaternion(pivot.quaternion).negate();
    if (renderer.shadowMap.enabled) {
      key.position.copy(pivot.position).add(keyOffset);
      key.target.position.copy(pivot.position);
    }
    const targetDistance = fitDistance / targetZoom;
    camera.position.z += (targetDistance - camera.position.z) * blend;
    camera.updateMatrixWorld();
    const animateFans =
      spinning && fanAssembly && (!fanAssembly.enclosed || inspectingFans);
    const movingTriggers = triggers?.update(still ? 1 : 1 - Math.exp(-dt * 24));
    sizeDrawingBuffer(Boolean(animateFans) || points.size > 0);
    if (animateFans) fanAssembly?.mixer.update(dt);
    // Use the projected outline rather than the empty corners between two grips.
    let left = Infinity,
      right = -Infinity,
      bottom = Infinity;
    for (const corner of silhouette) {
      projected
        .copy(corner)
        .sub(orbitCenter)
        .applyQuaternion(pivot.quaternion)
        .project(camera);
      left = Math.min(left, projected.x);
      right = Math.max(right, projected.x);
      bottom = Math.min(bottom, projected.y);
    }
    shadow.style.left = (left + right + 2) * 25 + "%";
    shadow.style.top = (1 - bottom) * 50 + "%";
    shadow.style.width = Math.min((right - left) * 39, 108) + "%";
    renderer.render(scene, camera);
    if (
      animateFans ||
      movingTriggers ||
      pivot.quaternion.angleTo(goal) > 0.0003 ||
      orbitCenter.distanceToSquared(aim) > 0.00000009 ||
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
    for (const corner of detail?.corners ?? silhouette) {
      projected.copy(corner).sub(aim).applyQuaternion(goal);
      const horizontal = Math.abs(projected.x) / (tangent * camera.aspect * 0.89);
      const vertical = Math.abs(projected.y) / (tangent * 0.87);
      fitDistance = Math.max(fitDistance, projected.z + Math.max(horizontal, vertical));
    }
  }

  function resize() {
    const box = canvas.getBoundingClientRect();
    width = Math.max(box.width, 1);
    height = Math.max(box.height, 1);
    camera.aspect = width / height;
    if (silhouette.length) fitView();
    camera.updateProjectionMatrix();
    invalidate();
  }

  function setZoom(factor: number) {
    targetZoom = Math.max(0.72, Math.min(2.65, targetZoom * factor));
    invalidate();
  }

  function preset(view: AstralView) {
    inspectingFans = false;
    fanAssembly?.inspect(false);
    triggers?.reset();
    detail = undefined;
    shadow.style.opacity = "";
    aim.set(0, 0, 0);
    goal.copy(poses[view]);
    fitView();
    targetZoom = 1;
    onViewChange(view);
    invalidate();
  }

  function inspect(selection: "artwork" | "fans" | "triggers", target: typeof detail) {
    if (!target) return;
    detail = target;
    inspectingFans = selection === "fans";
    fanAssembly?.inspect(inspectingFans);
    if (selection !== "triggers") triggers?.reset();
    shadow.style.opacity = "0";
    aim.copy(target.center);
    goal.copy(target.pose);
    fitView();
    targetZoom = 1;
    onViewChange(selection);
    invalidate();
  }

  function inspectPart(
    selection: "fans" | "triggers",
    part: { bounds: Box3; pose: Quaternion } | undefined,
  ) {
    if (part) {
      inspect(selection, {
        center: part.bounds.getCenter(new Vector3()),
        corners: boxCorners(part.bounds),
        pose: part.pose,
      });
    }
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
    (event) => {
      points.delete(event.pointerId);
      invalidate();
    },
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
          preset(initialView);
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
  function watchPixelDensity() {
    const query = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    query.addEventListener(
      "change",
      () => {
        watchPixelDensity();
        invalidate();
      },
      { once: true, ...eventOptions },
    );
  }
  watchPixelDensity();
  const visibility = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    lastTime = 0;
    if (inView) invalidate();
  });
  visibility.observe(canvas);
  document.addEventListener(
    "visibilitychange",
    () => {
      lastTime = 0;
      invalidate();
    },
    eventOptions,
  );
  reducedMotion.addEventListener("change", applyMotionPreference, eventOptions);
  window.addEventListener("sekai-motion-change", applyMotionPreference, eventOptions);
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
    if (!response.ok) throw new Error("Exhibit model unavailable");
    const gltf = await new GLTFLoader().parseAsync(
      await response.arrayBuffer(),
      modelUrl.slice(0, modelUrl.lastIndexOf("/") + 1),
    );
    if (!active) {
      disposeModel(gltf.scene);
      return;
    }
    const lens = gltf.scene.getObjectByName("Optical_side_window");
    if (lens instanceof Mesh) {
      const mappings = lens.userData.gltfExtensions?.KHR_materials_variants?.mappings;
      if (mappings?.length) {
        const alternate = (await gltf.parser.getDependency(
          "material",
          mappings[0].material,
        )) as Material;
        if (!active) {
          disposeModel(gltf.scene);
          disposeMaterials(new Set([alternate]));
          return;
        }
        optical = { mesh: lens, base: lens.material, alternate };
      }
    }
    root = gltf.scene;
    // Fine lettering on the light rail and oblique artwork can span several
    // texels along one axis. Keep the authored mipmaps and filter that footprint.
    if (printAnisotropy > 1) {
      for (const asset of gltf.parser.associations.keys()) {
        if (asset instanceof Texture) asset.anisotropy = printAnisotropy;
      }
    }
    const bounds = new Box3().setFromObject(root);
    const size = bounds.getSize(new Vector3());
    const longest = Math.max(size.x, size.y, size.z);
    if (!Number.isFinite(longest) || longest <= 0)
      throw new Error("Empty exhibit model");
    root.scale.multiplyScalar(3.576 / longest);
    bounds.setFromObject(root);
    const center = bounds.getCenter(new Vector3());
    root.position.sub(center);
    root.updateMatrixWorld(true);
    if (root.getObjectByName("Portrait_face")) {
      const figurine = root.getObjectByName("Convex_painted_eyes") !== undefined;
      if (figurine) {
        // Keep the directional reflections on the satin and enamel without
        // bleaching the whites or tinting the shaded half of the face grey.
        scene.environmentIntensity = 0.52;
        keyOffset.set(-3.6, 4.25, 4.6);
        key.intensity = 1.43;
        rim.intensity = 1.48;
        rim.position.set(3.4, 2.8, -2.9);
        const bounce = new DirectionalLight(0xffe6e0, 0.27);
        bounce.position.set(2.3, -1, 3.4);
        scene.add(bounce);
      }
      // Raking light lets the fringe shade the face and the skirt shade its lining.
      // The orthographic shadow bounds follow the normalized sculpt during close-ups.
      const radius = size.length() * (3.576 / longest) * 0.53;
      const lens = key.shadow.camera;
      lens.left = lens.bottom = -radius;
      lens.right = lens.top = radius;
      lens.near = 2;
      lens.far = 12;
      lens.updateProjectionMatrix();
      key.castShadow = true;
      const shadowSize =
        figurine && renderer.capabilities.maxTextureSize >= 4096 ? 2048 : 1024;
      key.shadow.mapSize.set(shadowSize, shadowSize);
      key.shadow.radius = shadowSize / 1024;
      key.shadow.normalBias = figurine ? 0.0035 : 0.006;
      key.shadow.bias = -0.0002;
      key.shadow.intensity = 0.63;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = PCFShadowMap;
      root.traverse((part) => {
        if (!(part instanceof Mesh)) return;
        const materials = Array.isArray(part.material)
          ? part.material
          : [part.material];
        part.castShadow = materials.every((material) => !material.transparent);
        part.receiveShadow = true;
      });
    } else {
      // A narrow reflection on dark anodized shells separates the ear cups,
      // shoulder buttons and adjacent panels from their rubber surrounds.
      const strip = new DirectionalLight(0xf0f6ff, 0.82);
      strip.position.set(4.5, 1.2, 1.9);
      scene.add(strip);
    }
    artwork = findArtwork(root);
    triggers = loadControllerTriggers(root);
    silhouette = sampleSilhouette(root);
    fanAssembly = loadFanAssembly(root, gltf.animations);
    if (fanAssembly) {
      spinning = !wantsStillness();
      onPlaybackChange(spinning);
    }
    pivot.add(root);
    // Draw the first successful frame before replacing the static poster.
    fitView();
    camera.position.z = fitDistance;
    draw(performance.now());
    onReady({
      hasArtwork: Boolean(artwork),
      fanCount: fanAssembly?.count ?? 0,
      fanLabels: Array.from(fanAssembly?.parts.keys() ?? []),
      triggerLabels: triggers?.labels,
    });
  }
  function dispose() {
    if (!active) return;
    active = false;
    events.abort();
    cancelAnimationFrame(frame);
    sizing.disconnect();
    visibility.disconnect();
    if (optical) {
      optical.mesh.material = optical.base;
      disposeMaterials(new Set([optical.alternate]));
    }
    fanAssembly?.dispose();
    if (root) disposeModel(root);
    key.shadow.dispose();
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
    showArtwork: () => inspect("artwork", artwork),
    showFans: (label) =>
      inspectPart("fans", label ? fanAssembly?.parts.get(label) : fanAssembly),
    showTriggers(side = "pair") {
      if (!triggers) return;
      inspectPart("triggers", triggers.view(side));
      if (side !== "pair") setZoom(1.45);
    },
    pressTrigger(side, down) {
      triggers?.press(side, down);
      lastTime = 0;
      invalidate();
    },
    slowFans(slow) {
      if (fanAssembly) fanAssembly.mixer.timeScale = slow ? 0.3 : 1;
    },
    zoom: setZoom,
    lenticular(roji) {
      if (optical) optical.mesh.material = roji ? optical.alternate : optical.base;
      invalidate();
    },
    fans(value) {
      manualPlayback = value;
      playFans(value);
    },
    dispose,
  };
}
