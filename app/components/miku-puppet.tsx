"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";
import { sitePath } from "@/lib/site-path";
import type { createPuppetRenderer } from "@/lib/miku-puppet-renderer";
import styles from "./miku-puppet.module.css";

type Props = {
  className?: string;
  greeting?: boolean;
  paused?: boolean;
  tracking?: "stage" | "window";
};

function direction(x: number, y: number) {
  if (Math.max(Math.abs(x), Math.abs(y)) < 0.24) return "center";
  if (Math.abs(x) >= Math.abs(y)) return x < 0 ? "left" : "right";
  return y < 0 ? "up" : "down";
}

function eyelid(t: number) {
  // A fast downstroke, short hold, then a slower reopening.
  if (t < 0 || t > 0.225) return 0;
  const fraction = Math.min(t / 0.075, 1, (0.225 - t) / 0.12);
  return fraction * fraction * (3 - 2 * fraction);
}

export function MikuPuppet({
  className,
  greeting = false,
  paused = false,
  tracking = "stage",
}: Props) {
  const rootRef = useRef<HTMLSpanElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const posterRef = useRef<HTMLImageElement>(null);
  const controls = useRef<{ refresh: () => void; greet: () => void } | null>(null);
  const large = tracking === "stage";

  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    const poster = posterRef.current;
    if (!root || !canvas || !poster) return;

    const target =
      tracking === "window"
        ? window
        : (root.closest("[data-miku-stage]") ?? root.parentElement ?? root);
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let onscreen = !("IntersectionObserver" in window);
    let stopped = false;
    let failed = false;
    let loading = false;
    let lost = false;
    let generation = 0;
    let frame = 0;
    let lastFrame = 0;
    let time = 0;
    let nextBlink = tracking === "window" ? 1.2 : 1.7;
    let waveAt = -2;
    let touchUntil = 0;
    let aimX = 0,
      aimY = 0,
      lookX = 0,
      lookY = 0,
      lagX = 0,
      lagY = 0;
    let renderer: ReturnType<typeof createPuppetRenderer> | undefined;

    function updateState(state: string) {
      if (root!.dataset.puppetState !== state) root!.dataset.puppetState = state;
    }

    function resize() {
      const size = Math.min(root!.clientWidth, root!.clientHeight);
      const limit = tracking === "stage" ? 1152 : 400;
      renderer?.resize(
        Math.max(
          1,
          Math.min(limit, Math.round(size * Math.min(window.devicePixelRatio || 1, 3))),
        ),
      );
    }

    function tick(now: number) {
      frame = window.requestAnimationFrame(tick);
      if (!renderer || (lastFrame && now - lastFrame < 1000 / 30 - 1)) return;
      const dt = lastFrame ? Math.min((now - lastFrame) / 1000, 0.09) : 0;
      lastFrame = now;
      time += dt;
      if (touchUntil && time > touchUntil) home();
      const easing = 1 - Math.exp(-dt * 8);
      lookX += (aimX - lookX) * easing;
      lookY += (aimY - lookY) * easing;
      const follow = 1 - Math.exp(-dt * 2.8);
      lagX += (lookX - lagX) * follow;
      lagY += (lookY - lagY) * follow;

      const blink = eyelid(time - nextBlink);
      if (time > nextBlink + 0.225) nextBlink = time + 2.9 + Math.random() * 2.1;
      const wave = Math.min(1, Math.max(0, (time - waveAt) / 0.92));
      const gesture = Math.sin(wave * Math.PI) * Math.sin(wave * Math.PI * 3.2);
      renderer.draw({ time, lookX, lookY, lagX, lagY, blink, gesture });
      const gaze = direction(lookX, lookY);
      const eye = blink > 0.76 ? "closed" : "open";
      const waving = wave < 1 ? "yes" : "no";
      if (root!.dataset.puppetGaze !== gaze) root!.dataset.puppetGaze = gaze;
      if (root!.dataset.puppetEye !== eye) root!.dataset.puppetEye = eye;
      if (root!.dataset.puppetWave !== waving) root!.dataset.puppetWave = waving;
      updateState("live");
    }

    async function prepare() {
      const loadId = ++generation;
      loading = true;
      try {
        const lids = new window.Image();
        lids.src = sitePath("/characters/companions/miku-blink.webp");
        const [api] = await Promise.all([
          import("@/lib/miku-puppet-renderer"),
          poster!.decode(),
          lids.decode(),
        ]);
        if (stopped || generation !== loadId) return;
        if (canMove() && onscreen && !document.hidden) {
          renderer = api.createPuppetRenderer(canvas!, poster!, lids);
          resize();
        }
      } catch {
        if (loadId === generation) failed = true;
      } finally {
        if (loadId === generation && !stopped) {
          loading = false;
          refresh();
        }
      }
    }

    function canMove() {
      return (
        !motion.matches &&
        document.documentElement.dataset.motion !== "off" &&
        root!.dataset.puppetPaused !== "yes"
      );
    }

    function refresh() {
      if (stopped) return;
      if (!canMove() || !onscreen || document.hidden || lost || failed) {
        window.cancelAnimationFrame(frame);
        frame = lastFrame = 0;
        updateState(canMove() && renderer && !lost && !failed ? "paused" : "poster");
      } else if (renderer && !frame) {
        tick(performance.now());
      } else if (!renderer && !loading) {
        void prepare();
      }
    }

    function home() {
      aimX = aimY = touchUntil = 0;
    }

    function aim(event: Event) {
      if (!frame || !(event instanceof PointerEvent)) return;
      let x: number, y: number;
      if (tracking === "window") {
        x = (event.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
        y = (event.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
      } else {
        const bounds = root!.getBoundingClientRect();
        x =
          (event.clientX - bounds.left - bounds.width / 2) /
          Math.max(1, bounds.width / 2);
        y =
          (event.clientY - bounds.top - bounds.height * 0.43) /
          Math.max(1, bounds.height / 2);
      }
      aimX = Math.max(-1, Math.min(1, x));
      aimY = Math.max(-1, Math.min(1, y));
      touchUntil = event.pointerType === "touch" ? time + 1.05 : 0;
    }

    function leave(event: Event) {
      // Touch browsers emit pointerleave on release; hold that last gaze for a beat.
      if (!(event instanceof PointerEvent) || event.pointerType !== "touch") home();
    }

    function contextLost(event: Event) {
      event.preventDefault();
      ++generation;
      lost = true;
      loading = false;
      renderer = undefined;
      refresh();
    }
    function contextRestored() {
      lost = failed = false;
      refresh();
    }

    controls.current = {
      refresh,
      greet: () => {
        waveAt = time;
      },
    };
    const observer =
      "IntersectionObserver" in window
        ? new IntersectionObserver(([entry]) => {
            onscreen = entry.isIntersecting;
            refresh();
          })
        : null;
    observer?.observe(root);
    const resizer = new ResizeObserver(resize);
    resizer.observe(root);
    const settings = new MutationObserver(refresh);
    settings.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-motion"],
    });
    motion.addEventListener("change", refresh);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("blur", home);
    target.addEventListener("pointermove", aim, { passive: true });
    target.addEventListener("pointerdown", aim, { passive: true });
    target.addEventListener("pointerleave", leave);
    canvas.addEventListener("webglcontextlost", contextLost);
    canvas.addEventListener("webglcontextrestored", contextRestored);
    refresh();
    return () => {
      stopped = true;
      ++generation;
      controls.current = null;
      window.cancelAnimationFrame(frame);
      settings.disconnect();
      observer?.disconnect();
      resizer.disconnect();
      motion.removeEventListener("change", refresh);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("blur", home);
      target.removeEventListener("pointermove", aim);
      target.removeEventListener("pointerdown", aim);
      target.removeEventListener("pointerleave", leave);
      canvas.removeEventListener("webglcontextlost", contextLost);
      canvas.removeEventListener("webglcontextrestored", contextRestored);
      renderer?.dispose();
      // Corner visits are brief; free the GPU slot when this canvas is truly detached.
      queueMicrotask(() => {
        if (renderer && !canvas.isConnected)
          canvas.getContext("webgl")?.getExtension("WEBGL_lose_context")?.loseContext();
      });
      updateState("poster");
    };
  }, [tracking]);

  useEffect(() => {
    controls.current?.refresh();
  }, [paused]);
  useEffect(() => {
    if (greeting) controls.current?.greet();
  }, [greeting]);

  return (
    <span
      ref={rootRef}
      className={[styles.puppet, className].filter(Boolean).join(" ")}
      data-miku-puppet=""
      data-puppet-state="poster"
      data-puppet-paused={paused ? "yes" : undefined}
      aria-hidden="true"
    >
      <Image
        ref={posterRef}
        className={styles.poster}
        alt=""
        width={large ? 1024 : 512}
        height={large ? 1024 : 512}
        src={sitePath(
          large
            ? "/characters/companions/miku-stage.webp"
            : "/characters/companions/miku-v1.webp",
        )}
        unoptimized
        draggable={false}
        loading={large ? "lazy" : "eager"}
      />
      <canvas ref={canvasRef} className={styles.canvas} width={1} height={1} />
    </span>
  );
}
