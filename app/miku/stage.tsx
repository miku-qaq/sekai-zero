"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { MikuPuppet } from "@/app/components/miku-puppet";
import styles from "./stage.module.css";

const lines = [
  "嗨，你来啦。",
  "看到你啦！",
  "今天的好心情，分你一半。",
  "再挥一次手吧！",
];

const subscribeHydration = () => () => {};

export function MikuStage() {
  const interactive = useSyncExternalStore(
    subscribeHydration,
    () => true,
    () => false,
  );
  const [paused, setPaused] = useState(false);
  const [greeting, setGreeting] = useState(false);
  const [line, setLine] = useState(0);
  const release = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(release.current), []);

  function greet() {
    if (release.current !== undefined) return;
    setLine((current) => (current + 1) % lines.length);
    setGreeting(true);
    release.current = window.setTimeout(() => {
      release.current = undefined;
      setGreeting(false);
    }, 1250);
  }

  return (
    <section
      className={styles.room}
      data-miku-stage
      data-paused={paused}
      data-interactive={interactive}
      aria-labelledby="miku-stage-title"
    >
      <div className={styles.sleeve}>
        <header className={styles.liner}>
          <span className={styles.score} aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <h1 id="miku-stage-title" className={styles.title}>
            初音<span>小舞台</span>
          </h1>
          <p className={styles.lyric} role="status" aria-atomic="true">
            <span aria-hidden="true">“</span>
            {lines[line]}
          </p>
        </header>
        <button
          type="button"
          className={styles.performer}
          onClick={greet}
          disabled={!interactive}
          aria-label={interactive ? "和初音打个招呼" : "微笑着挥手的初音未来"}
        >
          <span className={styles.disc} aria-hidden="true" />
          <MikuPuppet
            className={styles.puppet}
            greeting={greeting}
            tracking="stage"
            paused={paused}
          />
          <span className={styles.invite} aria-hidden="true">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
            >
              <path d="M4 12v1m4-5v9m4-13v16m4-12v9m4-6v2" strokeLinecap="round" />
            </svg>
            打个招呼
          </span>
        </button>
        <button
          type="button"
          className={styles.pause}
          disabled={!interactive}
          aria-label={paused ? "继续舞台动效" : "暂停舞台动效"}
          title={paused ? "继续舞台动效" : "暂停舞台动效"}
          onClick={() => setPaused((value) => !value)}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
            {paused ? (
              <path d="M8 5.8a.8.8 0 0 1 1.2-.7l9 6.2a.8.8 0 0 1 0 1.4l-9 6.2a.8.8 0 0 1-1.2-.7z" />
            ) : (
              <path d="M7 5.5h3.2v13H7zm6.8 0H17v13h-3.2z" />
            )}
          </svg>
        </button>
      </div>
    </section>
  );
}
