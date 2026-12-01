"use client";

import Image from "next/image";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { dimensionalFortunes } from "@/content/site";
import { browserTimers } from "@/lib/browser-timers";
import {
  createFortuneReveal,
  nextFortune,
  readFortuneAlbum,
  type FortunePhase,
} from "@/lib/fortune-draw";
import { sitePath } from "@/lib/site-path";
import styles from "./dimensional-gacha.module.css";

const ALBUM_KEY = "sekai-fortune-album";
const ALBUM_EVENT = "sekai-fortune-album-change";
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
const ids = dimensionalFortunes.map((card) => card.id);
const names = { miku: "初音未来", elaina: "伊蕾娜", bocchi: "波奇" };
const sceneCards = new Set<string>([
  "miku-rhythm",
  "elaina-curiosity",
  "bocchi-next-bar",
]);

function TicketArt({
  card,
  sizes,
}: {
  card: (typeof dimensionalFortunes)[number];
  sizes: string;
}) {
  const scene = sceneCards.has(card.id);
  return (
    <Image
      src={sitePath(
        scene
          ? `/artwork/interludes/${card.channel}.webp`
          : `/characters/${card.channel}-v1.webp`,
      )}
      alt=""
      width={scene ? 1254 : 1024}
      height={scene ? 414 : 1536}
      sizes={sizes}
      data-scene={scene || undefined}
      draggable={false}
    />
  );
}
let memoryAlbum: string | null = null;

function albumSnapshot() {
  if (memoryAlbum !== null) return memoryAlbum;
  try {
    return window.localStorage.getItem(ALBUM_KEY) ?? "[]";
  } catch {
    return "[]";
  }
}

function serverAlbum() {
  return "[]";
}

function subscribeAlbum(notify: () => void) {
  function updateStorage(event: StorageEvent) {
    if (event.key !== ALBUM_KEY && event.key !== null) return;
    memoryAlbum = null;
    notify();
  }
  window.addEventListener(ALBUM_EVENT, notify);
  window.addEventListener("storage", updateStorage);
  return () => {
    window.removeEventListener(ALBUM_EVENT, notify);
    window.removeEventListener("storage", updateStorage);
  };
}

function collectFortune(id: string) {
  const previous = readFortuneAlbum(albumSnapshot(), ids);
  if (previous.includes(id)) return;
  const serialized = JSON.stringify([...previous, id]);
  try {
    window.localStorage.setItem(ALBUM_KEY, serialized);
    memoryAlbum = null;
  } catch {
    memoryAlbum = serialized;
  }
  window.dispatchEvent(new Event(ALBUM_EVENT));
}

function allowsMotion() {
  return (
    document.documentElement.dataset.motion !== "off" &&
    !window.matchMedia(REDUCED_MOTION).matches
  );
}

/** Original character tickets, revealed on demand and kept in a device-local album. */
export function DimensionalGacha() {
  const [activeId, setActiveId] = useState<string>(ids[0]);
  const [phase, setPhase] = useState<FortunePhase>("idle");
  const [announcement, setAnnouncement] = useState("");
  const revealRef = useRef<ReturnType<typeof createFortuneReveal> | null>(null);
  const rawAlbum = useSyncExternalStore(subscribeAlbum, albumSnapshot, serverAlbum);
  const collected = useMemo(() => readFortuneAlbum(rawAlbum, ids), [rawAlbum]);
  const fortune =
    dimensionalFortunes.find((entry) => entry.id === activeId) ??
    dimensionalFortunes[0];
  const busy = phase !== "idle";

  useEffect(() => {
    const controller = createFortuneReveal({
      motionAllowed: allowsMotion,
      clock: browserTimers,
      onPhase: setPhase,
      onSelect(id) {
        setActiveId(id);
        const card = dimensionalFortunes.find((entry) => entry.id === id);
        if (card)
          setAnnouncement(`${names[card.channel]}：${card.title}。${card.message}`);
      },
    });
    revealRef.current = controller;
    const preference = window.matchMedia(REDUCED_MOTION);
    const update = () => controller.motionChanged();
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-motion"],
    });
    preference.addEventListener("change", update);
    window.addEventListener("sekai-motion-change", update);
    return () => {
      controller.destroy();
      revealRef.current = null;
      observer.disconnect();
      preference.removeEventListener("change", update);
      window.removeEventListener("sekai-motion-change", update);
    };
  }, []);

  function drawFortune() {
    const next = nextFortune(ids, activeId, readFortuneAlbum(albumSnapshot(), ids));
    // Persist only an accepted draw, before its animation can be interrupted by navigation.
    if (next && revealRef.current?.reveal(next, true)) collectFortune(next);
  }

  return (
    <div className={styles.machine}>
      <article
        className={styles.ticket}
        data-channel={fortune.channel}
        data-phase={phase}
        aria-busy={busy}
      >
        <div className={styles.stage} aria-hidden="true">
          <div className={styles.bookmark}>
            <span className={styles.cord} />
            <div className={styles.print}>
              <TicketArt
                key={fortune.id}
                card={fortune}
                sizes="(max-width: 650px) 38vw, 210px"
              />
            </div>
          </div>
        </div>
        <div className={styles.copy}>
          <div className={styles.heading}>
            <div className={styles.topline}>
              <span>{names[fortune.channel]}</span>
              <span className={styles.rarity}>{fortune.rarity}</span>
            </div>
            <h3>{fortune.title}</h3>
          </div>
          <p className={styles.message}>{fortune.message}</p>
          <p className={styles.action}>{fortune.action.replace(/^行动指令：/, "")}</p>
        </div>
        <div className={styles.controls}>
          <button
            className={styles.draw}
            type="button"
            onClick={drawFortune}
            aria-disabled={busy}
          >
            抽取下一张
          </button>
        </div>
      </article>
      <details className={styles.album}>
        <summary>
          <span>
            我的签册{" "}
            <b>
              {collected.length} / {dimensionalFortunes.length}
            </b>
          </span>
        </summary>
        <div className={styles.albumGrid}>
          {dimensionalFortunes.map((card, index) =>
            collected.includes(card.id) ? (
              <button
                className={styles.savedCard}
                key={card.id}
                type="button"
                data-channel={card.channel}
                aria-label={`翻看签卡：${card.title}`}
                aria-pressed={activeId === card.id}
                aria-disabled={busy}
                onClick={() => {
                  if (activeId !== card.id) revealRef.current?.reveal(card.id, false);
                }}
              >
                <TicketArt card={card} sizes="(max-width: 600px) 25vw, 140px" />
                <span>{card.title}</span>
              </button>
            ) : (
              <div
                className={styles.emptySlot}
                key={card.id}
                role="img"
                aria-label={`第 ${index + 1} 张签卡尚未遇见`}
              >
                <span aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
              </div>
            ),
          )}
        </div>
        <p className={styles.localNote}>小签保存在此浏览器。</p>
      </details>
      <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </span>
    </div>
  );
}
