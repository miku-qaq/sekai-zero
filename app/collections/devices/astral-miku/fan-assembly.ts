import { AnimationMixer, Box3, Euler, Quaternion, Vector3 } from "three";
import type { AnimationClip, Group, Object3D } from "three";

/** The same glTF rotation tracks drive the gallery and the downloadable model. */
export function loadFanAssembly(root: Group, clips: AnimationClip[]) {
  const clip = clips.find((entry) => entry.name === "Fans");
  if (!clip?.tracks.length) return;

  const bounds = new Box3();
  const covers: Object3D[] = [];
  const interior: Object3D[] = [];
  const labeled: Object3D[] = [];
  const angle = new Euler();
  let enclosed = false;
  root.traverse((part) => {
    if (part.userData.fanFocus) bounds.expandByObject(part, true);
    if (typeof part.userData.fanLabel === "string") labeled.push(part);
    if (part.userData.fanCover) covers.push(part);
    if (part.userData.fanInterior) {
      interior.push(part);
      part.visible = false;
    }
    if (Array.isArray(part.userData.fanView)) {
      const [pitch, yaw, roll] = part.userData.fanView;
      angle.set(pitch, yaw, roll);
      enclosed = part.userData.fanEnclosed === true;
    }
  });
  if (bounds.isEmpty()) return;

  // Leave room around the rotor for the grille, screws or outlet duct.
  const size = bounds.getSize(new Vector3());
  const diameter = [size.x, size.y, size.z].sort((a, b) => b - a)[1];
  bounds.expandByScalar(diameter * (enclosed ? 0.23 : 0.095));
  const parts = new Map<string, { bounds: Box3; pose: Quaternion }>();
  const pose = new Quaternion().setFromEuler(angle);
  labeled.sort(
    (a, b) =>
      Number(Boolean(b.userData.fanFocus)) - Number(Boolean(a.userData.fanFocus)),
  );
  for (const part of labeled) {
    const localBounds = new Box3().setFromObject(part, true);
    const dimensions = localBounds.getSize(new Vector3());
    localBounds.expandByScalar(
      Math.max(dimensions.x, dimensions.y, dimensions.z) * 0.12,
    );
    const view = part.userData.fanAngle;
    parts.set(part.userData.fanLabel, {
      bounds: localBounds,
      pose: Array.isArray(view)
        ? new Quaternion().setFromEuler(new Euler(view[0], view[1], view[2]))
        : pose,
    });
  }
  const mixer = new AnimationMixer(root);
  mixer.clipAction(clip).play();
  return {
    bounds,
    enclosed,
    mixer,
    count: clip.tracks.length,
    pose,
    parts,
    inspect(open: boolean) {
      for (const cover of covers) cover.visible = !open;
      for (const part of interior) part.visible = open;
    },
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(root);
    },
  };
}
