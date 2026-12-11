"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointer } from "react";
import type { Cartridge } from "@/content/cartridges";
import { GameCard } from "./cartridge";
import type { CardRenderer } from "./renderer";
import styles from "./inspection.module.css";

export function Inspection({ card, close }: { card: Cartridge; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const renderer = useRef<CardRenderer | null>(null);
  const [ready, setReady] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(343);
  const back = rotation > 90 && rotation < 270;
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const angle = useRef({ x: -0.13, y: -0.29 });
  const fallback = useRef<HTMLDivElement>(null);

  function paint(animated = false) {
    const { x, y } = angle.current;
    renderer.current?.position(x, y, animated);
    if (fallback.current)
      fallback.current.style.transform = `rotateX(${x}rad) rotateY(${y}rad)`;
    setRotation(((Math.round((y * 180) / Math.PI) % 360) + 360) % 360);
  }

  useEffect(() => {
    const box = dialog.current;
    const surface = canvas.current;
    if (!box || !surface) return;
    box.setAttribute("closedby", "any");
    box.showModal();
    const previous = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    let retired = false;
    function lost(event: Event) {
      event.preventDefault();
      setReady(false);
    }
    surface.addEventListener("webglcontextlost", lost);
    async function load() {
      const { createRenderer } = await import("./renderer");
      if (retired) return;
      const model = await createRenderer(surface!, card);
      if (retired) {
        model.dispose();
        return;
      }
      renderer.current = model;
      model.position(angle.current.x, angle.current.y, false);
      setReady(true);
    }
    load().catch(() => {
      if (!retired) setReady(false);
    });
    return () => {
      retired = true;
      surface.removeEventListener("webglcontextlost", lost);
      renderer.current?.dispose();
      renderer.current = null;
      document.documentElement.style.overflow = previous;
      box.close();
    };
  }, [card]);

  function move(event: ReactPointer<HTMLDivElement>) {
    const start = drag.current;
    if (!start || start.id !== event.pointerId) return;
    const sensitivity = 5 / Math.min(event.currentTarget.clientWidth, 520);
    angle.current.y += (event.clientX - start.x) * sensitivity;
    angle.current.x = Math.max(
      -1.5,
      Math.min(1.5, angle.current.x + (event.clientY - start.y) * sensitivity),
    );
    start.x = event.clientX;
    start.y = event.clientY;
    paint();
  }
  function turn() {
    angle.current = {
      x: 0,
      y: (Math.floor(angle.current.y / Math.PI + 0.5) + 1) * Math.PI,
    };
    paint(true);
  }
  function reset() {
    angle.current = { x: 0, y: 0 };
    setZoom(1);
    paint(true);
  }

  return (
    <dialog
      className={styles.dialog}
      aria-label={card.title + " · 360° 检视"}
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClose={(e) => {
        if (!e.currentTarget.open) close();
      }}
    >
      <div className={styles.box}>
        <header>
          <h2>{card.title}</h2>
          <button
            type="button"
            aria-label="关闭检视"
            onClick={close}
            className={styles.close}
          >
            ×
          </button>
        </header>
        <div
          className={styles.viewport}
          role="slider"
          aria-valuemin={0}
          aria-valuemax={360}
          aria-valuenow={rotation}
          aria-valuetext={rotation + "°"}
          aria-label="拖动旋转卡带，方向键调整角度"
          tabIndex={0}
          onPointerDown={(e) => {
            if (!e.isPrimary || e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
          }}
          onPointerMove={move}
          onLostPointerCapture={() => {
            drag.current = null;
          }}
          onKeyDown={(e) => {
            if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key))
              return;
            e.preventDefault();
            if (e.key === "ArrowLeft" || e.key === "ArrowRight")
              angle.current.y += e.key === "ArrowLeft" ? -0.28 : 0.28;
            else
              angle.current.x = Math.max(
                -1.5,
                Math.min(1.5, angle.current.x + (e.key === "ArrowUp" ? -0.2 : 0.2)),
              );
            paint(true);
          }}
        >
          <div className={styles.object} style={{ transform: "scale(" + zoom + ")" }}>
            <canvas ref={canvas} aria-hidden="true" data-rendered={ready} />
            <div className={styles.fallback} ref={fallback} hidden={ready}>
              <GameCard card={card} />
              <span className={styles.back} data-gen={card.generation}>
                <b>Nintendo</b>
                <code>{card.generation === 1 ? "HAC-008" : "BEE-006"}</code>
                <i />
              </span>
            </div>
          </div>
        </div>
        <p className={styles.detail}>
          Nintendo Switch{card.generation === 2 ? " 2" : ""} · {card.code}
        </p>
        <div className={styles.actions}>
          <button type="button" onClick={turn}>
            {back ? "看正面" : "看背面"}
          </button>
          <button
            type="button"
            aria-label="缩小"
            disabled={zoom <= 0.8}
            onClick={() => setZoom((value) => Math.max(0.8, value - 0.2))}
          >
            −
          </button>
          <button
            type="button"
            aria-label="放大"
            disabled={zoom >= 1.6}
            onClick={() => setZoom((value) => Math.min(1.6, value + 0.2))}
          >
            ＋
          </button>
          <button type="button" onClick={reset}>
            复位
          </button>
        </div>
      </div>
    </dialog>
  );
}
