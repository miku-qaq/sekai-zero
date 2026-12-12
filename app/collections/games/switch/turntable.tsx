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
import { lightCard, liftCard, reducedMotion, setLight } from "./card-light";
import styles from "./vault.module.css";

import {
  launch,
  launchTime,
  landing,
  offsetFromCenter,
  pose,
  wrap,
  type Layout,
} from "./track";

function initialStyle(view: Layout, offset: number, count: number) {
  const wide = pose(view, offset, count, false);
  const narrow = pose(view, offset, count, true);
  return {
    "--row": wide.transform,
    "--arc": narrow.transform,
    "--opacity": wide.opacity,
    "--compact-opacity": narrow.opacity,
    "--layer": wide.zIndex,
  } as CSSProperties;
}

type Props = {
  view: Layout;
  cards: Cartridge[];
  index: number;
  drawn: boolean;
  spinning: boolean;
  choose: () => number;
  finish: () => void;
  select: (card: Cartridge) => void;
  inspect: (card: Cartridge) => void;
};

const CardFace = memo(GameCard);

export function Turntable({
  view,
  cards,
  index,
  drawn,
  spinning,
  choose,
  finish,
  select,
  inspect,
}: Props) {
  const stage = useRef<HTMLDivElement>(null);
  const spines = useRef<HTMLElement[]>([]);
  const trail = useRef<HTMLDivElement>(null);
  const hub = useRef<HTMLSpanElement>(null);
  const lastSpark = useRef({ x: 0, y: 0, time: -Infinity, next: 0 });
  const position = useRef(index);
  const compact = useRef(false);
  const inFlight = useRef(false);
  const frame = useRef(0);
  const previousView = useRef(view);
  const glide = useRef<{ target: number; speed: number } | null>(null);
  const spread = useRef(0);
  // The parent remounts the rack when the result set changes. Keep its SSR
  // poses stable so a selection doesn't restyle every card and descendant.
  const [initial] = useState(() =>
    cards.map((_, i) => initialStyle(view, i - index, cards.length)),
  );
  const drag = useRef<{
    id: number;
    timer?: number;
    held?: HTMLButtonElement;
    x: number;
    y: number;
    start: number;
    step: number;
    interrupted: boolean;
    spread: number;
    axis?: "x" | "y" | "diagonal";
    distance: number;
    lastTime: number;
    speed: number;
  } | null>(null);
  const count = cards.length;
  const suppressClick = useRef(false);

  // All paths (drag, snap and draw) share one unwrapped playhead. Animation
  // frames never render React or recalculate an inherited CSS variable.
  function paint(next: number, open = 0) {
    const rack = stage.current;
    if (!rack) return;
    position.current = next;
    spread.current = open;
    if (hub.current) {
      const show = open > 0.87 && (view === "星轨" || !compact.current);
      if (hub.current.hidden === show) hub.current.hidden = !show;
    }
    const slots = rack.children;
    for (let i = 0; i < count; i++) {
      const slot = slots[i] as HTMLButtonElement;
      const style = slot.style;
      const p = pose(view, i - next, count, compact.current, open, next);
      // Preserve compositor layers while cards leave and re-enter the frame.
      // Restore visibility for keyboard navigation as soon as the draw ends.
      if (spinning && style.visibility !== "visible") style.visibility = "visible";
      if (!p.opacity) {
        if (spinning) {
          if (style.opacity !== "0") style.opacity = "0";
        } else if (style.visibility !== "hidden") style.visibility = "hidden";
        continue;
      }
      if (style.visibility !== "visible") style.visibility = "visible";
      style.transform = p.transform;
      const spine = spines.current[i].style;
      if (p.shell || spine.transform) spine.transform = p.shell;
      const opacity = String(Math.round(p.opacity * 100) / 100);
      if (style.opacity !== opacity) style.opacity = opacity;
      const z = String(p.zIndex);
      if (style.zIndex !== z) style.zIndex = z;
      if (spinning || p.shell) continue;
      const d = offsetFromCenter(i - next, count);
      const facing = d < -0.55 ? "left" : d > 0.55 ? "right" : "centre";
      if (slot.dataset.side !== facing) slot.dataset.side = facing;
    }
  }

  function settle(target: number) {
    cancelAnimationFrame(frame.current);
    const initial = position.current;
    const coast = glide.current;
    glide.current = null;
    const delta = coast
      ? coast.target - initial
      : offsetFromCenter(target - initial, count);
    const startSpread = spread.current;
    if ((Math.abs(delta) < 0.001 && !startSpread) || reducedMotion()) {
      paint(target);
      return;
    }
    // Match the release speed with a cubic ease-out and preserve direction
    // across wrap-around, even for a flick longer than half the filtered rack.
    const duration =
      coast && coast.speed * delta > 0
        ? Math.max(190, Math.min(730, (3 * delta) / coast.speed))
        : Math.min(820, 245 + 100 * Math.abs(delta));
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, now - start) / duration);
      if (t < 1) {
        const progress = coast ? 1 - (1 - t) ** 3 : t * t * (3 - 2 * t);
        const remaining = Math.min(1, ((1 - t) * duration) / 300);
        let open = startSpread * remaining ** 2 * (3 - 2 * remaining);
        if (view === "阵列" && !coast && Math.abs(delta) > 1) {
          // Lower the print before travelling to a distant slot. Only the
          // destination should rise above the rail.
          open = Math.max(open, Math.min(1, progress * 6, (1 - progress) * 5));
        }
        paint(initial + delta * progress, open);
        frame.current = requestAnimationFrame(tick);
      } else {
        frame.current = 0;
        paint(target);
      }
    };
    frame.current = requestAnimationFrame(tick);
  }

  const play = useEffectEvent(() => {
    const rack = stage.current!;
    const from = previousView.current;
    previousView.current = view;
    const wasSpinning = inFlight.current;
    inFlight.current = spinning;
    compact.current = matchMedia("(max-width: 700px)").matches;
    if (spinning) {
      for (const animation of rack.getAnimations({ subtree: true })) {
        if (animation.id === "arrange-cards" || animation.id === "lift-card")
          animation.cancel();
      }
      if (count === 1 || reducedMotion()) {
        frame.current = requestAnimationFrame(finish);
        return;
      }
      const initial = position.current;
      let plan: ReturnType<typeof landing> | undefined;
      let last: number | undefined;
      let ms = 0;
      function spin(now: number) {
        // A missed frame must not teleport a card past the centre. Normally
        // this follows wall time, including on 120 Hz and 30 Hz displays.
        ms += Math.min(34, now - (last ?? now));
        last = now;
        if (!plan && ms >= launchTime) {
          plan = landing(count, choose() - initial);
        }
        if (plan && ms >= plan.duration) {
          paint(initial + plan.at(plan.duration).distance);
          finish();
          return;
        }
        const { distance, open } = plan ? plan.at(ms) : launch(count, ms);
        paint(initial + distance, open);
        frame.current = requestAnimationFrame(spin);
      }
      frame.current = requestAnimationFrame(spin);
    } else if (wasSpinning || from !== view) {
      paint(index);
      if (wasSpinning || reducedMotion()) return;
      for (const [i, slot] of Array.from(rack.children).entries()) {
        for (const anim of slot.getAnimations()) {
          if (anim.id === "arrange-cards") anim.cancel();
        }
        const before = pose(from, i - index, count, compact.current);
        if (!(slot instanceof HTMLElement) || slot.style.visibility === "hidden")
          continue;
        const transform = before.opacity ? before.transform : slot.style.transform;
        slot.animate([{ transform, opacity: before.opacity }, {}], {
          id: "arrange-cards",
          duration: 420,
          easing: "cubic-bezier(.2,.8,.18,1)",
        });
      }
    } else settle(index);
  });

  useLayoutEffect(() => {
    spines.current = Array.from(stage.current!.children, (slot) =>
      slot.querySelector<HTMLElement>("[data-spine]")!,
    );
  }, []);

  useLayoutEffect(() => {
    play();
    return () => cancelAnimationFrame(frame.current);
  }, [index, count, view, spinning]);

  const refresh = useEffectEvent(() => {
    compact.current = matchMedia("(max-width: 700px)").matches;
    if (spinning && reducedMotion()) {
      cancelAnimationFrame(frame.current);
      finish();
    } else if (!spinning) {
      cancelAnimationFrame(frame.current);
      paint(index);
    }
  });
  useEffect(() => {
    const width = matchMedia("(max-width: 700px)");
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    function update() {
      refresh();
    }
    motion.addEventListener("change", update);
    width.addEventListener("change", update);
    window.addEventListener("sekai-motion-change", update);
    return () => {
      motion.removeEventListener("change", update);
      width.removeEventListener("change", update);
      window.removeEventListener("sekai-motion-change", update);
    };
  }, []);

  useEffect(() => {
    function cancelHold() {
      const state = drag.current;
      if (!state) return;
      window.clearTimeout(state.timer);
      if (state.held) state.held.removeAttribute("data-held");
      if (stage.current) delete stage.current.dataset.dragging;
      drag.current = null;
    }
    function reset() {
      if (!drag.current) return;
      cancelHold();
      refresh();
    }
    window.addEventListener("blur", reset);
    return () => {
      window.removeEventListener("blur", reset);
      cancelHold();
    };
  }, [view, index, spinning]);

  // Reuse a bounded pool. Pointer movement never adds nodes or triggers a render.
  function sparkle(event: PointerEvent<HTMLDivElement>) {
    const layer = trail.current;
    const last = lastSpark.current;
    const { clientX: x, clientY: y, timeStamp: time } = event;
    if (
      !layer ||
      !event.isPrimary ||
      (event.type !== "pointerdown" &&
        (time - last.time < 46 || Math.hypot(x - last.x, y - last.y) < 18)) ||
      reducedMotion()
    )
      return;
    const mote = layer.children[last.next] as HTMLElement;
    const rect = layer.getBoundingClientRect();
    mote.style.left = x - rect.left + "px";
    mote.style.top = y - rect.top + "px";
    for (const animation of mote.getAnimations()) animation.cancel();
    mote.animate(
      [
        { opacity: 0, transform: "translate(-50%, -50%) scale(.3)" },
        { opacity: 1, transform: "translate(-50%, -65%) scale(1)", offset: 0.18 },
        { opacity: 0, transform: "translate(-50%, -210%) rotate(80deg) scale(.15)" },
      ],
      { duration: 430, easing: "ease-out" },
    );
    lastSpark.current = { x, y, time, next: (last.next + 1) % layer.children.length };
  }

  const lastTurn = useRef(-Infinity);
  const onWheel = useEffectEvent((event: WheelEvent) => {
    if (spinning || count < 2 || event.ctrlKey || event.metaKey || drag.current) return;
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
    if (spinning || !event.isPrimary || event.button !== 0) return;
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    if (event.pointerType === "mouse") sparkle(event);
    suppressClick.current = false;
    const rack = event.currentTarget;
    const width = rack.clientWidth;
    let step = Math.min(176, width * (view === "画廊" ? 0.44 : 0.3));
    if (view === "阵列") step = Math.min(164, width * 0.206);
    if (view === "转盘" && compact.current) step = rack.clientHeight * 0.315;
    drag.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      start: position.current,
      step,
      interrupted: Math.abs(offsetFromCenter(position.current - index, count)) > 0.12,
      spread: spread.current,
      distance: 0,
      lastTime: event.timeStamp,
      speed: 0,
    };
    const slot = (event.target as Element).closest("button");
    if (!slot) return;
    const state = drag.current;
    state.timer = window.setTimeout(() => {
      if (drag.current !== state || state.axis || !slot.isConnected) return;
      state.held = slot;
      suppressClick.current = true;
      rack.setPointerCapture(state.id);
      liftCard(slot, true);
    }, 360);
  }
  function move(event: PointerEvent<HTMLDivElement>) {
    const state = drag.current;
    if (!state && event.pointerType === "mouse") sparkle(event);
    if (!state || state.id !== event.pointerId) return;
    const dx = state.x - event.clientX;
    const dy = state.y - event.clientY;
    if (state.held) {
      if (!reducedMotion()) setLight(state.held, 0.38 - dx / 185, 0.42 - dy / 185);
      return;
    }
    if (!state.axis) {
      if (Math.hypot(dx, dy) < 6) return;
      window.clearTimeout(state.timer);
      state.axis =
        view === "阵列"
          ? "diagonal"
          : view === "画廊" || Math.abs(dx) > Math.abs(dy)
            ? "x"
            : "y";
      event.currentTarget.dataset.dragging = "true";
      suppressClick.current = true;
      for (const effect of event.currentTarget.getAnimations({ subtree: true })) {
        if (effect.id === "arrange-cards" || effect.id === "lift-card") effect.cancel();
      }
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    if (count === 1) return;
    const travel =
      state.axis === "diagonal"
        ? (dx - dy) * Math.SQRT1_2
        : state.axis === "x"
          ? dx
          : dy;
    const distance = travel / state.step;
    const elapsed = Math.max(4, event.timeStamp - state.lastTime);
    const speed = (distance - state.distance) / elapsed;
    state.speed += (speed - state.speed) * (1 - Math.exp(-elapsed / 36));
    state.lastTime = event.timeStamp;
    state.distance = distance;
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      const open =
        view === "阵列" ? Math.min(1, state.spread + Math.abs(state.distance) * 2) : 0;
      paint(state.start + state.distance, open);
    });
  }
  function release(event: PointerEvent<HTMLDivElement>) {
    const state = drag.current;
    if (!state || state.id !== event.pointerId) return;
    drag.current = null;
    window.clearTimeout(state.timer);
    delete event.currentTarget.dataset.dragging;
    if (state.held) {
      liftCard(state.held, false);
      settle(index);
      return;
    }
    if (
      event.type !== "pointerup" ||
      (!state.axis && !state.interrupted) ||
      count === 1
    ) {
      settle(index);
      return;
    }
    suppressClick.current = true;
    cancelAnimationFrame(frame.current);
    const idle = Math.max(0, event.timeStamp - state.lastTime - 20);
    const speed = reducedMotion() ? 0 : state.speed * Math.max(0, 1 - idle / 65);
    const momentum = Math.max(-3.6, Math.min(3.6, speed * 165));
    const target = Math.round(state.start + state.distance + momentum);
    const next = wrap(target, count);
    glide.current = { target, speed };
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
      {spinning && (view === "星轨" || view === "转盘") && (
        <span ref={hub} hidden className={styles.hub} aria-hidden="true">
          <svg viewBox="0 0 80 80" fill="currentColor">
            <path d="M40 7Q44 35 67 40Q44 45 40 73Q36 45 13 40Q36 35 40 7Z" />
            <path d="M61 8Q62 17 69 18Q62 19 61 28Q60 19 53 18Q60 17 61 8M17 52Q18 60 25 61Q18 62 17 70Q16 62 9 61Q16 60 17 52" />
          </svg>
        </span>
      )}
      <div className={styles.orbit} aria-hidden="true">
        {view === "星轨" && (
          <>
            <i />
            <i />
          </>
        )}
      </div>
      <div ref={trail} className={styles.trail} aria-hidden="true">
        {Array.from({ length: 10 }, (_, i) => (
          <i key={i} />
        ))}
      </div>
      <div
        className={styles.rack}
        ref={stage}
        inert={spinning}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={release}
        onPointerCancel={release}
        onContextMenu={(event) => {
          if (drag.current) event.preventDefault();
        }}
        onLostPointerCapture={(event) => {
          if (event.target === event.currentTarget) release(event);
        }}
        onPointerLeave={(event) => {
          if (
            event.pointerType === "mouse" &&
            !drag.current?.axis &&
            !drag.current?.held
          )
            release(event);
        }}
      >
        {cards.map((card, i) => (
          <button
            key={card.id}
            type="button"
            className={styles.slot}
            data-title={card.title}
            onPointerMove={lightCard}
            onPointerDown={lightCard}
            style={initial[i]}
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
                paint(next);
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
            <span className={styles.float}>
              <span className={styles.surface}>
                <CardFace card={card} />
              </span>
              {i === index && !spinning && (
                <span aria-hidden="true" className={styles.reveal} data-drawn={drawn}>
                  {Array.from({ length: drawn ? 12 : 6 }, (_, n) => (
                    <i
                      key={n}
                      style={
                        {
                          "--angle": (n + 0.5) * (drawn ? 30 : 60) + "deg",
                        } as CSSProperties
                      }
                    />
                  ))}
                </span>
              )}
            </span>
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
