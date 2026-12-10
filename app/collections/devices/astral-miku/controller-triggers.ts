import { Box3, MathUtils, Matrix4, Quaternion, Vector3 } from "three";
import type { Group } from "three";

export type TriggerSide = "left" | "right";
export type TriggerView = TriggerSide | "pair";
export type TriggerLabels = Record<TriggerSide, string>;

const sides = ["left", "right"] as const;
const hingeAxis = new Vector3(1, 0, 0);
const gripSideUp = new Vector3(0, 0, -1);
const origin = new Vector3();

export function loadControllerTriggers(root: Group) {
  function readSide(side: TriggerSide) {
    const trigger = root.getObjectByName("trigger-" + side);
    const bumper = root.getObjectByName("bumper-" + side);
    if (!trigger || !bumper) return;
    const { pressDegrees, buttonLabel } = trigger.userData;
    if (!Number.isFinite(pressDegrees) || typeof buttonLabel !== "string") return;
    const rest = trigger.quaternion.clone();
    const pressed = rest
      .clone()
      .multiply(
        new Quaternion().setFromAxisAngle(hingeAxis, MathUtils.degToRad(pressDegrees)),
      );
    // Include the fixed bumper so the gap and the moving edge can be compared.
    const bounds = new Box3().setFromObject(trigger, true).expandByObject(bumper, true);
    return { trigger, buttonLabel, bounds, rest, pressed, down: false };
  }
  const left = readSide("left");
  const right = readSide("right");
  if (!left || !right) return;
  const buttons = { left, right };
  return {
    labels: { left: left.buttonLabel, right: right.buttonLabel },
    view(side: TriggerView) {
      const pair = side === "pair";
      const bounds = pair
        ? left.bounds.clone().union(right.bounds)
        : buttons[side].bounds.clone();
      const size = bounds.getSize(new Vector3());
      bounds.expandByScalar(Math.max(size.x, size.y, size.z) * (pair ? 0.05 : 0.12));
      // Keep the player's left trigger on the left and the shoulder legends upright.
      const direction = new Vector3(
        pair ? 0 : side === "left" ? -0.56 : 0.56,
        1,
        -0.35,
      );
      const pose = new Quaternion()
        .setFromRotationMatrix(new Matrix4().lookAt(direction, origin, gripSideUp))
        .invert();
      return { bounds, pose };
    },
    press(side: TriggerSide, down: boolean) {
      buttons[side].down = down;
    },
    reset() {
      for (const side of sides) buttons[side].down = false;
    },
    update(blend: number) {
      let moving = false;
      for (const side of sides) {
        const { trigger, down, pressed, rest } = buttons[side];
        const target = down ? pressed : rest;
        if (trigger.quaternion.equals(target)) continue;
        trigger.quaternion.slerp(target, blend);
        if (trigger.quaternion.angleTo(target) < 0.0001)
          trigger.quaternion.copy(target);
        else moving = true;
      }
      return moving;
    },
  };
}
