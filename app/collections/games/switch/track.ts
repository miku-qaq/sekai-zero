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

// The front of the wheel travels vertically past the viewer. The distant
// ends curve back to the right, with a gap below the selected print.
// Each point is [x, y, scale] in rack coordinates, starting four slots back.
const wheel = [
  [62, -35, 0.68],
  [36, -24, 0.73],
  [16, -21, 0.8],
  [-2, -18, 0.87],
  [-15, -14, 1],
  [-10, 26, 0.94],
  [7, 40, 1.01],
  [32, 49, 1.05],
  [65, 63, 1.08],
];

// Catmull-Rom keeps the tangents continuous as a swipe crosses each slot.
function wheelPoint(d: number, axis: number) {
  const n = Math.floor(d) + 4;
  const t = d - Math.floor(d);
  const a = wheel[Math.max(0, n - 1)][axis];
  const b = wheel[n][axis];
  const c = wheel[n + 1][axis];
  const e = wheel[Math.min(wheel.length - 1, n + 2)][axis];
  return (
    b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - e + t * (3 * (b - c) + e - a)))
  );
}

// Project the 3.2 mm shell behind the label in the face's own coordinates.
// The same projection works when a mobile compositor flattens nested 3D.
function shellOffset(yaw: number, pitch: number) {
  const angle = (yaw * Math.PI) / 180;
  const dx = -(3.2 / 21.4) * Math.tan(angle);
  const dy = ((3.2 / 31.2) * Math.tan((pitch * Math.PI) / 180)) / Math.cos(angle);
  // Span the entire depth, including the strip between the two rounded rims.
  return `translate3d(${(50 * dx).toFixed(2)}%, ${(50 * dy).toFixed(2)}%, 0) scale(${(1 + Math.abs(dx)).toFixed(4)},${(1 + Math.abs(dy)).toFixed(4)})`;
}

// Coordinates are percentages of the rack, not the progressively scaled
// cartridge. Keep the centre path independent from the foreshortening.
export function pose(
  view: Layout,
  offset: number,
  count: number,
  small: boolean,
  open = 0,
  position = 0,
) {
  // More cards fit on the far end of the rail. Wrap halfway between slots
  // so an even-sized filtered set still displays its last card at rest.
  const front = Math.min(3.5, Math.floor((count - 1) / 2) + 0.5);
  const d =
    view === "阵列"
      ? wrap(offset + front, count) - front
      : offsetFromCenter(offset, count);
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
  } else if (view === "转盘" && small) {
    if (count < 7) {
      const angle = (d * 2 * Math.PI) / count;
      const near = Math.cos(angle);
      x = 5 - 24 * near;
      y = 26 * Math.sin(angle) - 4 * near;
      scale = 0.72 + 0.22 * near;
      yaw = 43 * Math.sin(angle);
      z = 100 + Math.round(10 * near);
      opacity = 1;
    } else {
      const u = Math.max(-3.99, Math.min(3.99, d));
      x = wheelPoint(u, 0);
      y = wheelPoint(u, 1);
      scale = wheelPoint(u, 2) - 0.07 * open * focus;
      yaw = 69 * Math.tanh(d * 0.39);
      roll = -Math.max(0, d) * 3.4;
      // Preserve front-to-back order, even between two snap positions.
      z = 100 + Math.round(d + position);
      opacity = smooth((Math.min(4, count / 2) - depth) / 0.64);
    }
    pitch = -17;
  } else if (view === "转盘") {
    // Even out spacing on the narrow ends of the oval. The full loop
    // is visible only during the roll, including for two or four matches.
    const angle = (d * Math.PI * 2) / count;
    const phase = angle - 0.135 * Math.sin(2 * angle);
    const near = Math.cos(phase);
    const across = Math.sin(phase);
    const horizontal = 41 * across;
    const rest = side * (20 * Math.min(1, depth) + 15.4 * Math.max(0, depth - 1));
    const crowd = smooth((count - 7) / 8);
    const ringSize = mix(0.38 + 0.12 * near, 0.29 + 0.111 * near, crowd);
    // Fold the hidden row continuously behind the oval. At the wrap seam
    // both limits share the same point, even halfway through opening.
    const fold = Math.min(count / 2, limit + 0.9);
    const arc = (1 - open) * smooth((fold - depth) / 0.48);
    x = mix(horizontal, rest, arc);
    y = mix(27 * near, 5 - Math.min(depth, 3) * 8.5, arc);
    scale = mix(ringSize, 1 / (1 + 0.286 * depth), arc);
    yaw = mix(-across * 32, -side * Math.min(39, depth * 23) - focus * 5, arc);
    pitch = -7;
    roll = mix(across * 4, -focus * 2 + side * (1 - focus) * 3.5, arc);
    z = 100 + Math.round(near * 4);
    opacity = mix(fade, 1, open);
  } else if (view === "阵列") {
    // A straight line receding in perspective. The lifted cartridge still
    // sits behind the nearer row, so overlapping labels never swap places.
    const distance = d / (1 + 0.09 * Math.max(-3, d));
    const lift = (1 - open) * focus;
    x = (small ? 13.8 : 12) * distance;
    y = small ? 14 - 12.8 * distance - 29 * lift : 7 - 7.8 * distance - 19 * lift;
    scale = (small ? 0.91 : 0.77) * (1 - 0.078 * distance) + 0.1 * lift;
    pitch = -19;
    yaw = -32 + Math.max(-9, Math.min(12, distance * 3));
    roll = 2;
    z = 100 - Math.round(d + position);
    const far = Math.min(count - front, small ? 5.9 : 6.7);
    opacity = smooth(Math.min(d + front, far - d) / 0.5);
  } else {
    x =
      side *
      (Math.min(1, depth) * (small ? 39 : 22.5) +
        Math.max(0, depth - 1) * (small ? 31 : 18.8));
    scale = 0.93 + 0.17 * focus - 0.08 * Math.min(3, depth);
    y = -3 + (1 - scale) * 16;
    yaw = -side * Math.min(42, depth * 27);
  }
  if (!opacity) return { opacity: 0, transform: "none", shell: "", zIndex: z };
  return {
    opacity,
    zIndex: z,
    shell: view === "转盘" || view === "阵列" ? shellOffset(yaw, pitch) : "",
    transform: `translate(-50%, -50%) translate3d(${x.toFixed(3)}cqw,${y.toFixed(3)}cqh,0) scale(${scale.toFixed(4)}) perspective(760px) rotateZ(${roll.toFixed(2)}deg) rotateX(${pitch}deg) rotateY(${yaw.toFixed(2)}deg)`,
  };
}
