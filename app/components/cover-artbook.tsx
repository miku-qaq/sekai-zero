"use client";

import { useRef, type PointerEvent, type ReactNode } from "react";
import styles from "../home.module.css";

/** Touch swipes select the same native radios that also work before hydration. */
export function CoverArtbook({ children }: { children: ReactNode }) {
  const start = useRef<{ id: number; x: number; y: number } | null>(null);

  function begin(event: PointerEvent<HTMLElement>) {
    if (
      event.pointerType !== "touch" ||
      !event.isPrimary ||
      !(event.target instanceof Element) ||
      !event.target.closest("[data-sheet]")
    )
      return;
    start.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
  }

  function finish(event: PointerEvent<HTMLElement>) {
    const point = start.current;
    if (!point || point.id !== event.pointerId) return;
    start.current = null;
    const dx = event.clientX - point.x;
    if (Math.abs(dx) < 35 || Math.abs(dx) < 1.5 * Math.abs(event.clientY - point.y))
      return;
    const radios = Array.from(
      event.currentTarget.querySelectorAll<HTMLInputElement>(
        'input[name="home-cover"]',
      ),
    );
    const selected = radios.findIndex((radio) => radio.checked);
    if (selected < 0) return;
    const offset = dx < 0 ? 1 : -1;
    radios[(selected + offset + radios.length) % radios.length].click();
  }
  return (
    <figure
      className={styles.artbook}
      onPointerDown={begin}
      onPointerUp={finish}
      onPointerCancel={() => {
        start.current = null;
      }}
    >
      {children}
    </figure>
  );
}
