"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import styles from "./collections.module.css";

export function RoomShelf({ children }: { children: ReactNode }) {
  const shelf = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: true });

  useEffect(() => {
    const el = shelf.current;
    if (!el) return;
    const update = () => {
      const start = el.scrollLeft < 2;
      const end = el.scrollWidth - el.clientWidth - el.scrollLeft < 2;
      setEdges((previous) =>
        previous.start === start && previous.end === end ? previous : { start, end },
      );
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    el.addEventListener("scroll", update, { passive: true });
    return () => {
      observer.disconnect();
      el.removeEventListener("scroll", update);
    };
  }, []);

  function turn(direction: number) {
    const el = shelf.current;
    if (!el) return;
    el.scrollBy({ left: direction * el.clientWidth * 0.8 });
  }

  return (
    <section aria-labelledby="collection-directory-title" className={styles.directory}>
      <div className={styles.shelfHeading}>
        <h2 id="collection-directory-title">展柜目录</h2>
        {(!edges.start || !edges.end) && (
          <div className={styles.paging}>
            <button
              type="button"
              aria-label="向前浏览展柜"
              aria-controls="room-shelf"
              disabled={edges.start}
              onClick={() => turn(-1)}
            >
              ←
            </button>
            <button
              type="button"
              aria-label="向后浏览展柜"
              aria-controls="room-shelf"
              disabled={edges.end}
              onClick={() => turn(1)}
            >
              →
            </button>
          </div>
        )}
      </div>
      <div id="room-shelf" ref={shelf} className={styles.rooms}>
        {children}
      </div>
    </section>
  );
}
