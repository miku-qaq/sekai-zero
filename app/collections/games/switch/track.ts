export type Layout = "转盘" | "阵列" | "画廊" | "星轨";

export function wrap(index: number, count: number) {
  return ((index % count) + count) % count;
}

export function offsetFromCenter(offset: number, count: number) {
  return wrap(offset + count / 2, count) - count / 2;
}

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (v: number) => clamp(v) ** 2 * (3 - 2 * clamp(v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

// Time in milliseconds, distance in slots. The draw is sampled once the rack
// has accelerated. Match both position and velocity at the two joins.
export const launchTime = 480;
const brakeTime = 1440;
const speed = (count: number) => Math.min(11.8, count * 1.08) / 1000;

export function launch(count: number, ms: number) {
  const u = clamp(ms / launchTime);
  return {
    distance: speed(count) * launchTime * (u ** 3 - 0.5 * u ** 4),
    open: smooth(u * 1.28),
  };
}

export function landing(count: number, offset: number) {
  const rate = speed(count);
  const ramp = rate * launchTime * 0.5;
  const brake = (rate * brakeTime) / 3;
  const minimum = Math.max(count, rate * 1080);
  const distance = minimum + wrap(offset - minimum, count);
  const coast = (distance - ramp - brake) / rate;
  const duration = launchTime + coast + brakeTime;
  return {
    duration,
    at(ms: number) {
      if (ms < launchTime) return launch(count, ms);
      const remaining = Math.max(0, duration - ms);
      return {
        distance:
          remaining > brakeTime
            ? ramp + rate * (ms - launchTime)
            : distance - brake * (remaining / brakeTime) ** 3,
        open: smooth(remaining / 670),
      };
    },
  };
}

// Coordinates are percentages of the rack, not the progressively scaled
// cartridge. Keep the centre path independent from the foreshortening.
export function pose(
  view: Layout,
  offset: number,
  count: number,
  small: boolean,
  open = 0,
) {
  const d = offsetFromCenter(offset, count);
  const depth = Math.abs(d);
  const side = Math.sign(d);
  const focus = smooth(1 - depth);
  const limit = Math.min(count / 2, small ? 1.94 : 2.94);
  const fade = smooth((limit - depth) / 0.6);
  let x = 0,
    y = 0,
    scale = 1,
    yaw = 0,
    pitch = 0,
    roll = 0;
  let opacity = fade;
  let z = 100 - Math.round(depth);

  if (count === 1) {
    scale = 1;
  } else if (view === "星轨") {
    // Close the gap at twelve o'clock as the selected card rejoins the orbit.
    const gap = 1 - open;
    const angle =
      ((d - Math.max(-1, Math.min(d, 1)) * gap * 0.5) * 2 * Math.PI) / (count - gap);
    const pull = 1 - focus * gap;
    x = Math.sin(angle) * (small ? 38 : 36) * pull;
    y = -Math.cos(angle) * 36 * pull;
    const satellite = count < 8 ? 0.3 : small ? 0.213 : 0.222;
    scale = mix(small ? 0.82 : 0.76, satellite, pull);
    roll = x * 0.22 - (1 - pull) * 4;
    yaw = -x * 0.36;
    opacity = 1;
    z = 100 + Math.round(5 * (1 - pull));
  } else if (view === "转盘") {
    // Even out spacing on the narrow ends of the oval. The full loop
    // is visible only during the roll, including for two or four matches.
    const angle = (d * Math.PI * 2) / count;
    const phase = angle - (small ? 0.042 : 0.135) * Math.sin(2 * angle);
    const near = Math.cos(phase);
    const across = Math.sin(phase);
    const horizontal = (small ? 38 : 41) * across;
    const step = small ? 33 : 20;
    const rest =
      side * (step * Math.min(1, depth) + (small ? 26 : 15.4) * Math.max(0, depth - 1));
    const crowd = smooth((count - 7) / 8);
    const ringSize = small
      ? mix(0.33 + 0.12 * near, 0.21 + 0.058 * near, crowd)
      : mix(0.38 + 0.12 * near, 0.29 + 0.111 * near, crowd);
    // Fold the hidden row continuously behind the oval. At the wrap seam
    // both limits share the same point, even halfway through opening.
    const fold = Math.min(count / 2, limit + 0.9);
    const arc = (1 - open) * smooth((fold - depth) / 0.48);
    x = mix(horizontal, rest, arc);
    y = mix((small ? 32 : 27) * near, 5 - Math.min(depth, 3) * 8.5, arc);
    scale = mix(ringSize, (small ? 0.926 : 1) / (1 + 0.286 * depth), arc);
    yaw = mix(-across * 32, -side * Math.min(39, depth * 23) - focus * 5, arc);
    pitch = -7;
    roll = mix(across * 4, -focus * 2 + side * (1 - focus) * 3.5, arc);
    z = 100 + Math.round(near * 4);
    opacity = mix(fade, 1, open);
  } else if (view === "阵列") {
    // Preserve space on both sides of the lifted card. Bound the rise and
    // perspective so the near cards don't disappear under the controls.
    const lean = Math.tanh(d * 0.63);
    const step = small ? 32.5 : 19;
    x =
      side * (step * Math.min(1, depth) + (small ? 23 : 15.7) * Math.max(0, depth - 1));
    y = (small ? -28 : -20) * lean + 1 - focus * 5;
    scale = 0.655 - 0.085 * lean + 0.3 * focus;
    yaw = -34 + 22 * focus + open * lean * 10;
    pitch = -10 + open * (1 - focus) * 12;
    roll = 2.2;
    z = 100 + Math.round(8 * focus - d);
  } else {
    x =
      side *
      (Math.min(1, depth) * (small ? 39 : 22.5) +
        Math.max(0, depth - 1) * (small ? 31 : 18.8));
    scale = 0.93 + 0.17 * focus - 0.08 * Math.min(3, depth);
    y = -3 + (1 - scale) * 16;
    yaw = -side * Math.min(42, depth * 27);
  }
  return {
    opacity,
    zIndex: z,
    transform: `translate(-50%, -50%) translate3d(${x.toFixed(3)}cqw,${y.toFixed(3)}cqh,0) scale(${scale.toFixed(4)}) rotateZ(${roll.toFixed(2)}deg) rotateY(${yaw.toFixed(2)}deg) rotateX(${pitch}deg)`,
  };
}
