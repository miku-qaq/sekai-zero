"use client";

import {
  useEffect,
  useEffectEvent,
  useRef,
  type CSSProperties,
  type PointerEvent,
} from "react";
import type { Cartridge } from "@/content/cartridges";
import { GameCard } from "./cartridge";
import styles from "./vault.module.css";

export function wrap(index: number, count: number) {
  return ((index % count) + count) % count;
}

function pose(
  offset: number,
  count: number,
): CSSProperties & { "--arc": string; "--row": string; "--edge": string } {
  const distance = wrap(offset + count / 2, count) - count / 2;
  const depth = Math.abs(distance);
  const side = Math.sign(distance);
  const focus = Math.max(0, 1 - depth);
  const x = side * (Math.min(1, depth) * 96 + Math.max(0, depth - 1) * 65);
  const y = -Math.min(depth, 4) * 7;
  const scale = 1 / (1 + 0.28 * depth);
  const angle = -side * Math.min(51, depth * 20) - focus * 9;
  // A portrait screen has room for a vertical arc around the left-hand card.
  const radians = (distance * 2 * Math.PI) / count;
  const compact = count <= 4;
  const arcX = compact
    ? -48 * Math.cos(radians)
    : -53 + 62 * Math.min(depth, 1) + 41 * Math.max(0, depth - 1);
  const arcY = compact
    ? 40 * Math.sin(radians)
    : side * 63 * (1 - Math.exp(-depth * 0.72));
  // Fade out the farthest slot before wrapping around a short filtered set.
  const opacity = compact
    ? 1
    : Math.min(1, Math.max(0, (Math.min(4.9, count / 2) - depth) * 2));
  return {
    opacity,
    visibility: opacity ? "visible" : "hidden",
    zIndex: Math.round(1000 - depth * 120),
    "--edge": `${-angle * 0.195}cqw`,
    "--arc": `translate(${count === 1 ? 0 : arcX}%,${arcY}%) scale(${1 / (1 + 0.36 * depth)}) perspective(740px) rotateX(-8deg) rotateY(${-4 - side * Math.min(28, depth * 13)}deg) rotateZ(${-focus * 4 - side * 5 * (1 - focus)}deg)`,
    "--row": `translate(${x}%,${y}%) scale(${scale}) perspective(900px) rotateX(-6deg) rotateY(${angle}deg) rotateZ(${-focus * 4 + side * (1 - focus) * 3}deg)`,
  };
}

type Props = {
  cards: Cartridge[];
  index: number;
  select: (card: Cartridge) => void;
  inspect: (card: Cartridge) => void;
};

export function Turntable({ cards, index, select, inspect }: Props) {
  const stage = useRef<HTMLDivElement>(null);
  const position = useRef(index);
  const frame = useRef(0);
  const drag = useRef<{
    id: number;
    x: number;
    y: number;
    start: number;
    moved: boolean;
    axis?: "x" | "y";
  } | null>(null);
  const count = cards.length;

  function draw(next: number) {
    position.current = next;
    const slots = stage.current?.children;
    if (!slots) return;
    for (let i = 0; i < slots.length; i++) {
      const slot = slots[i] as HTMLElement;
      const style = pose(i - next, count);
      slot.style.visibility = style.visibility ?? "";
      slot.style.opacity = String(style.opacity);
      slot.style.zIndex = String(style.zIndex);
      for (const key of ["--arc", "--row", "--edge"] as const) {
        slot.style.setProperty(key, style[key]);
      }
    }
  }

  function settle(target: number) {
    cancelAnimationFrame(frame.current);
    const start = position.current;
    const delta = wrap(target - start + count / 2, count) - count / 2;
    if (
      Math.abs(delta) < 0.001 ||
      matchMedia("(prefers-reduced-motion: reduce)").matches ||
      document.documentElement.dataset.motion === "off"
    ) {
      draw(target);
      return;
    }
    const began = performance.now();
    const animate = (now: number) => {
      const progress = Math.min(1, Math.max(0, now - began) / 390);
      draw(start + delta * (1 - (1 - progress) ** 4));
      if (progress < 1) frame.current = requestAnimationFrame(animate);
      else draw(target);
    };
    frame.current = requestAnimationFrame(animate);
  }

  const align = useEffectEvent(settle);
  useEffect(() => {
    align(index);
    return () => cancelAnimationFrame(frame.current);
  }, [index, count]);

  const lastTurn = useRef(-Infinity);
  const onWheel = useEffectEvent((event: WheelEvent) => {
    if (count < 2 || event.ctrlKey || event.metaKey) return;
    const dx =
      Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    if (!dx) return;
    event.preventDefault();
    if (
      performance.now() - lastTurn.current < 215 ||
      (event.deltaMode === 0 && Math.abs(dx) < 3)
    )
      return;
    lastTurn.current = performance.now();
    select(cards[wrap(index + Math.sign(dx), count)]);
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
    drag.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      start: position.current,
      moved: false,
    };
  }
  function move(event: PointerEvent<HTMLDivElement>) {
    const state = drag.current;
    if (!state || event.pointerId !== state.id || count < 2) return;
    const dx = state.x - event.clientX;
    const dy = state.y - event.clientY;
    if (!state.moved) {
      if (Math.hypot(dx, dy) < 6) return;
      cancelAnimationFrame(frame.current);
      state.axis = Math.abs(dy) > Math.abs(dx) ? "y" : "x";
      state.moved = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    const step = Math.min(164, event.currentTarget.clientWidth * 0.3);
    draw(state.start + (state.axis === "x" ? dx : dy) / step);
  }
  function release(event: PointerEvent<HTMLDivElement>) {
    const state = drag.current;
    if (!state || state.id !== event.pointerId) return;
    drag.current = null;
    if (!state.moved) return;
    const travel = position.current - state.start;
    const next =
      event.type === "pointercancel"
        ? index
        : wrap(Math.round(position.current + Math.sign(travel) * 0.23), count);
    if (next === index) settle(index);
    else select(cards[next]);
  }
  return (
    <div className={styles.turntable} role="group" aria-label="卡带转盘">
      <div className={styles.orbit} />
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
            style={pose(i - index, count)}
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
              const offset =
                event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 1;
              const next =
                event.key === "Home"
                  ? 0
                  : event.key === "End"
                    ? count - 1
                    : wrap(index + offset, count);
              select(cards[next]);
              const button = stage.current?.querySelectorAll("button").item(next);
              requestAnimationFrame(() => button?.focus({ preventScroll: true }));
            }}
            onClick={() => (i === index ? inspect(card) : select(card))}
          >
            <GameCard card={card} />
          </button>
        ))}
      </div>
    </div>
  );
}
