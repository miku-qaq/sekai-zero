"use client";

import {
  memo,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from "react";
import type { Cartridge } from "@/content/cartridges";
import { GameCard } from "./cartridge";
import styles from "./vault.module.css";

type Layout = "转盘" | "阵列" | "画廊" | "星轨";

export function wrap(index: number, count: number) {
  return ((index % count) + count) % count;
}

function offsetFromCenter(offset: number, count: number) {
  return wrap(offset + count / 2, count) - count / 2;
}

function reducedMotion() {
  return (
    document.documentElement.dataset.motion === "off" ||
    matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

// The same transform sequence keeps the cards upright as the display changes.
function place(x: number, y: number, scale: number, yaw: number, pitch = 0, roll = 0) {
  return `translate(${x}%, ${y}%) perspective(850px) scale(${scale}) rotateZ(${roll}deg) rotateY(${yaw}deg) rotateX(${pitch}deg)`;
}

function pose(view: Layout, offset: number, count: number) {
  const d = offsetFromCenter(offset, count);
  const depth = Math.abs(d);
  const side = Math.sign(d);
  const lift = Math.max(0, 1 - depth);
  if (view === "星轨") {
    // Reserve the middle for the selected game and distribute all other cards
    // on one continuous ellipse, including the seam opposite the selection.
    const angle =
      (side * (Math.max(1, depth) - 0.5) * 2 * Math.PI) / Math.max(1, count - 1);
    const focus = lift * lift * (3 - 2 * lift);
    const x = Math.sin(angle) * (1 - focus);
    const y = -Math.cos(angle) * (1 - focus);
    const scale = count < 8 ? 0.31 : 0.255;
    const orbit = (radius: number, magnification: number) =>
      `translate(${x * radius}cqw, ${y * 38}cqh) scale(${scale + (magnification - scale) * focus}) rotateZ(${9 * x - 5 * focus}deg) rotateY(${-x * 15 - 8 * focus}deg)`;
    return {
      opacity: 1,
      visibility: "visible",
      zIndex: Math.round(100 + focus * 1000 + y * 10),
      "--edge": "3.4cqw",
      "--lip": "2.2cqw",
      "--arc": orbit(39, 0.84),
      "--row": orbit(36, 0.76),
    };
  }
  const opacity =
    count <= 4 ? 1 : Math.max(0, Math.min(1, (Math.min(count / 2, 5.8) - depth) * 2));
  const layer = {
    opacity,
    visibility: opacity ? "visible" : "hidden",
    zIndex: Math.round(1000 - depth * 100),
  };
  if (view === "阵列") {
    // A receding line, with the nearest game pulled up and out of its slot.
    const scale = 1 / (1 + Math.max(-1.8, d) * 0.105);
    const run = d * scale;
    const elevation = 24 - 32 * lift;
    const yaw = -31 + lift * 13;
    return {
      ...layer,
      zIndex: Math.round(1000 - d * 60 + lift * 500),
      "--edge": "6.2cqw",
      "--lip": "-4.5cqw",
      "--arc": place(
        run * 32,
        elevation - run * 27,
        scale * (0.89 + 0.13 * lift),
        yaw,
        -13,
        3,
      ),
      "--row": place(
        run * 65,
        elevation - run * 16,
        scale * (0.85 + 0.13 * lift),
        yaw,
        -14,
        4,
      ),
    };
  }
  if (view === "画廊") {
    const x = side * (Math.min(depth, 1) * 103 + Math.max(depth - 1, 0) * 76);
    const scale = 1 + lift * 0.19 - Math.min(depth, 4) * 0.15;
    const yaw = -side * Math.min(21, depth * 13);
    return {
      ...layer,
      "--edge": `${-yaw * 0.21}cqw`,
      "--lip": "1cqw",
      "--arc": place(x, -4 + depth * 2, scale, yaw),
      "--row": place(x, -3 + depth * 0.5, scale * 0.94, yaw),
    };
  }
  const spread = Math.min(depth, 1);
  const further = Math.max(0, depth - 1);
  const x = side * (spread * 98 + further * 63);
  const angle = -side * Math.min(32, depth * 13) - lift * 7;
  const scale = 1 / (1 + 0.24 * depth);
  // Portrait screens turn on a vertical arc. Short sets carousel around a full oval.
  const rad = (d * 2 * Math.PI) / count;
  const arcX =
    count === 1
      ? 0
      : count <= 4
        ? -44 * Math.cos(rad)
        : -46 + 58 * spread + 40 * further;
  const arcY =
    count <= 4
      ? 48 * Math.sin(rad)
      : side * (41 * spread + 15 * (1 - Math.exp(-further * 0.65)));
  return {
    ...layer,
    "--edge": `${-angle * 0.21}cqw`,
    "--lip": "-3cqw",
    "--arc": place(
      arcX,
      arcY,
      scale,
      -5 - side * Math.min(depth * 15, 36),
      -10,
      -lift * 3,
    ),
    "--row": place(
      x,
      -Math.min(depth, 4) * 6,
      scale,
      angle,
      -8,
      -3 * lift + side * spread * 3,
    ),
  };
}

type Props = {
  view: Layout;
  cards: Cartridge[];
  index: number;
  select: (card: Cartridge) => void;
  inspect: (card: Cartridge) => void;
};

const CardFace = memo(GameCard);

export function Turntable({ view, cards, index, select, inspect }: Props) {
  const stage = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState(index);
  const frame = useRef(0);
  const previousView = useRef(view);
  const drag = useRef<{
    id: number;
    x: number;
    y: number;
    start: number;
    axis?: "x" | "y" | "diagonal";
    distance: number;
    lastTime: number;
    speed: number;
  } | null>(null);
  const count = cards.length;
  const suppressClick = useRef(false);

  useLayoutEffect(() => {
    const from = previousView.current;
    previousView.current = view;
    if (!stage.current || from === view || reducedMotion()) return;
    const layout = matchMedia("(max-width: 700px)").matches ? "--arc" : "--row";
    for (const [i, slot] of Array.from(stage.current.children).entries()) {
      const start = pose(from, i - index, count);
      if (!start.opacity) continue;
      slot.animate([{ transform: "translate(-50%, -50%) " + start[layout] }, {}], {
        id: "arrange-cards",
        duration: 520,
        easing: "cubic-bezier(.2,.8,.18,1)",
      });
    }
  }, [view, index, count]);

  function settle(target: number) {
    cancelAnimationFrame(frame.current);
    const delta = offsetFromCenter(target - position, count);
    if (Math.abs(delta) < 0.001 || reducedMotion()) {
      setPosition(target);
      return;
    }
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, now - start) / 420);
      if (t < 1) {
        setPosition(position + delta * (1 - (1 - t) ** 4));
        frame.current = requestAnimationFrame(tick);
      } else setPosition(target);
    };
    frame.current = requestAnimationFrame(tick);
  }
  const align = useEffectEvent(settle);
  useEffect(() => {
    frame.current = requestAnimationFrame(() => align(index));
    return () => cancelAnimationFrame(frame.current);
  }, [index, count, view]);

  const lastTurn = useRef(-Infinity);
  const onWheel = useEffectEvent((event: WheelEvent) => {
    if (count < 2 || event.ctrlKey || event.metaKey) return;
    const delta =
      Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    if (!delta) return;
    event.preventDefault();
    if (
      performance.now() - lastTurn.current < 235 ||
      (event.deltaMode === 0 && Math.abs(delta) < 3)
    )
      return;
    lastTurn.current = performance.now();
    select(cards[wrap(index + Math.sign(delta), count)]);
  });
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    function wheel(event: WheelEvent) {
      onWheel(event);
    }
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);

  function down(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0) return;
    suppressClick.current = false;
    drag.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      start: position,
      distance: 0,
      lastTime: event.timeStamp,
      speed: 0,
    };
  }
  function move(event: PointerEvent<HTMLDivElement>) {
    const state = drag.current;
    if (!state || state.id !== event.pointerId) return;
    const dx = state.x - event.clientX;
    const dy = state.y - event.clientY;
    if (!state.axis) {
      if (Math.hypot(dx, dy) < 6) return;
      cancelAnimationFrame(frame.current);
      state.axis =
        view === "阵列"
          ? "diagonal"
          : view === "画廊" || Math.abs(dx) > Math.abs(dy)
            ? "x"
            : "y";
      state.start = position;
      suppressClick.current = true;
      for (const effect of event.currentTarget.getAnimations({ subtree: true })) {
        if (effect.id === "arrange-cards") effect.cancel();
      }
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    if (count === 1) return;
    const step = Math.min(
      176,
      event.currentTarget.clientWidth * (view === "画廊" ? 0.44 : 0.3),
    );
    const travel =
      state.axis === "diagonal"
        ? (dx - dy) * Math.SQRT1_2
        : state.axis === "x"
          ? dx
          : dy;
    const distance = travel / step;
    const elapsed = Math.max(10, event.timeStamp - state.lastTime);
    state.speed = 0.5 * state.speed + (0.5 * (distance - state.distance)) / elapsed;
    state.lastTime = event.timeStamp;
    state.distance = distance;
    setPosition(state.start + distance);
  }
  function release(event: PointerEvent<HTMLDivElement>) {
    const state = drag.current;
    if (!state || state.id !== event.pointerId) return;
    drag.current = null;
    if (!state.axis) return;
    const momentum =
      event.timeStamp - state.lastTime > 90
        ? 0
        : Math.max(-0.42, Math.min(0.42, state.speed * 55));
    const target = state.start + state.distance + momentum;
    const next =
      event.type === "pointercancel" ? index : wrap(Math.round(target), count);
    if (next === index) settle(index);
    else select(cards[next]);
  }

  return (
    <div
      className={styles.turntable}
      data-view={view}
      role="group"
      aria-label={"卡带" + view}
    >
      <div className={styles.orbit} aria-hidden="true" />
      <div
        className={styles.rack}
        ref={stage}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={release}
        onPointerCancel={release}
      >
        {cards.map((card, i) => (
          <button
            key={card.id}
            type="button"
            className={styles.slot}
            style={pose(view, i - position, count) as CSSProperties}
            aria-label={i === index ? "检视" + card.title : "选中" + card.title}
            tabIndex={i === index ? 0 : -1}
            aria-current={i === index ? "true" : undefined}
            onKeyDown={(event) => {
              if (
                ![
                  "ArrowLeft",
                  "ArrowRight",
                  "ArrowUp",
                  "ArrowDown",
                  "Home",
                  "End",
                ].includes(event.key)
              )
                return;
              event.preventDefault();
              const direction =
                event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 1;
              const next =
                event.key === "Home"
                  ? 0
                  : event.key === "End"
                    ? count - 1
                    : wrap(index + direction, count);
              if (event.key === "Home" || event.key === "End") {
                cancelAnimationFrame(frame.current);
                setPosition(next);
              }
              select(cards[next]);
              const button = stage.current?.querySelectorAll("button").item(next);
              requestAnimationFrame(() => button?.focus({ preventScroll: true }));
            }}
            onClick={(event) => {
              if (event.detail && suppressClick.current) return;
              if (i === index) inspect(card);
              else select(card);
            }}
          >
            <CardFace card={card} />
            {view === "画廊" && (
              <span className={styles.mirror} aria-hidden="true">
                <CardFace card={card} />
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
