"use client";

import { useEffect, useId, useRef, useState } from "react";
import Image from "next/image";
import { sitePath } from "@/lib/site-path";
import type { AstralControls, AstralView } from "./astral-scene";
import styles from "./astral-viewer.module.css";

const views: { id: AstralView; label: string }[] = [
  { id: "studio", label: "斜前方" },
  { id: "front", label: "风扇面" },
  { id: "back", label: "背板" },
  { id: "rail", label: "灯带侧" },
  { id: "ports", label: "接口" },
];

export function AstralViewer() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const shadow = useRef<HTMLDivElement>(null);
  const controls = useRef<AstralControls | null>(null);
  const helpId = useId();
  const [state, setState] = useState<"loading" | "ready" | "fallback">("loading");
  const [view, setView] = useState<AstralView | "free">("studio");
  const [spinning, setSpinning] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const surface = canvas.current,
      shade = shadow.current;
    if (!surface || !shade) return;
    let alive = true;
    let mounted: AstralControls | null = null;
    async function mount() {
      try {
        const { mountAstralScene } = await import("./astral-scene");
        if (!alive || !surface || !shade) return;
        mounted = mountAstralScene(
          surface,
          shade,
          sitePath("/models/astral-miku.glb"),
          () => {
            if (alive) setState("ready");
          },
          () => {
            if (alive) setState("fallback");
          },
          setView,
        );
        controls.current = mounted;
      } catch {
        if (alive) setState("fallback");
      }
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          observer.disconnect();
          void mount();
        }
      },
      { rootMargin: "200px" },
    );
    observer.observe(surface);
    return () => {
      alive = false;
      observer.disconnect();
      mounted?.dispose();
      controls.current = null;
    };
  }, [attempt]);

  const ready = state === "ready";
  return (
    <section
      className={styles.viewer}
      aria-label="显卡三维展柜"
      data-astral-state={state}
      data-astral-view={view}
    >
      <div className={styles.stage} data-astral-stage="">
        <div className={styles.shadow} aria-hidden="true" ref={shadow} />
        <Image
          className={styles.poster}
          src={sitePath("/models/astral-miku-poster.webp")}
          alt="ROG 夜神 RTX 5080 初音未来版三维模型的斜前方视图"
          fetchPriority="high"
          fill
          unoptimized
          loading="eager"
        />
        <canvas
          key={attempt}
          className={styles.canvas}
          ref={canvas}
          tabIndex={ready ? 0 : -1}
          aria-label="旋转与缩放显卡模型"
          aria-describedby={helpId}
        />
      </div>
      <div className={styles.toolbar}>
        <div className={styles.presets} role="group" aria-label="观察角度">
          {views.map((item) => (
            <button
              key={item.id}
              type="button"
              disabled={!ready}
              aria-pressed={view === item.id}
              onClick={() => controls.current?.preset(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className={styles.adjust} role="group" aria-label="展柜控制">
          <button
            type="button"
            className={styles.fan}
            aria-pressed={spinning}
            disabled={!ready}
            onClick={() => {
              const next = !spinning;
              setSpinning(next);
              controls.current?.fans(next);
            }}
          >
            <span className={styles.play} aria-hidden="true">
              {spinning ? "Ⅱ" : "▷"}
            </span>
            风扇演示
          </button>
          <span className={styles.zoom}>
            <button
              type="button"
              aria-label="缩小模型"
              disabled={!ready}
              onClick={() => controls.current?.zoom(1 / 1.2)}
            >
              −
            </button>
            <button
              type="button"
              aria-label="放大模型"
              disabled={!ready}
              onClick={() => controls.current?.zoom(1.2)}
            >
              ＋
            </button>
          </span>
        </div>
      </div>
      <div className={styles.help} id={helpId}>
        {state === "ready" && (
          <span>拖动旋转，滚轮或双指缩放。用键盘时，方向键旋转，Home 复位。</span>
        )}
        {state === "loading" && (
          <>
            <span role="status" className={styles.loading}>
              三维模型加载中…
            </span>
            <noscript> 可查看展品预览图，启用 JavaScript 后可旋转模型。</noscript>
          </>
        )}
        {state === "fallback" && (
          <>
            <span role="status">当前显示模型预览图。</span>{" "}
            <button
              type="button"
              onClick={() => {
                setState("loading");
                setView("studio");
                setSpinning(false);
                setAttempt((value) => value + 1);
              }}
            >
              重新加载三维视图
            </button>
          </>
        )}
      </div>
    </section>
  );
}
