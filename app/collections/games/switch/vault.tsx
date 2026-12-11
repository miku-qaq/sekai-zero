"use client";

import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import { cartridges, cartridgeCounts, type Cartridge } from "@/content/cartridges";
import { sitePath } from "@/lib/site-path";
import { GameCard } from "./cartridge";
import { Turntable, wrap } from "./turntable";
import { lightCard } from "./card-light";
import { Inspection } from "./inspection";
import { Keepsake } from "./keepsake";
import styles from "./vault.module.css";

const views = ["转盘", "阵列", "画廊", "星轨", "列表"] as const;
const viewKeys = {
  转盘: "",
  阵列: "stack",
  画廊: "gallery",
  星轨: "stars",
  列表: "list",
};
const generations = ["全部", "一代", "二代"] as const;
const defaultId = "splatoon-3";

function subscribe(listener: () => void) {
  window.addEventListener("popstate", listener);
  window.addEventListener("cartridge-change", listener);
  return () => {
    window.removeEventListener("popstate", listener);
    window.removeEventListener("cartridge-change", listener);
  };
}

function updateSelection(key: "view" | "card", value: string) {
  const url = new URL(location.href);
  if (value) url.searchParams.set(key, value);
  else url.searchParams.delete(key);
  history.replaceState(history.state, "", url);
  window.dispatchEvent(new Event("cartridge-change"));
}

function normalize(value: string) {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
}

function matches(card: Cartridge, query: string) {
  const text = normalize([card.title, card.aliases, card.code, card.region].join(" "));
  return query
    .trim()
    .split(/\s+/)
    .every((word) => text.includes(normalize(word)));
}

export function Vault() {
  const params = new URLSearchParams(
    useSyncExternalStore(
      subscribe,
      () => location.search,
      () => "",
    ),
  );
  const view = views.find((name) => viewKeys[name] === params.get("view")) ?? "转盘";
  const [generation, setGeneration] = useState(0);
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [inspecting, setInspecting] = useState(false);
  const [touring, setTouring] = useState(false);
  const [drawn, setDrawn] = useState<string | null>(null);
  const stage = useRef<HTMLElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const selection = params.get("card") || defaultId;
  const visible = cartridges.filter(
    (card) => (!generation || card.generation === generation) && matches(card, query),
  );
  const index = Math.max(
    0,
    visible.findIndex((card) => card.id === selection),
  );
  const current = visible[index];
  function select(card: Cartridge, surprise = false) {
    setDrawn(surprise ? card.id : null);
    updateSelection("card", card.id);
  }
  function draw() {
    if (visible.length < 2) return;
    setTouring(false);
    // Commit the result immediately, so a gesture can always interrupt the spin.
    const offset = 1 + Math.floor(Math.random() * (visible.length - 1));
    select(visible[wrap(index + offset, visible.length)], true);
  }
  function step(amount: number) {
    select(visible[wrap(index + amount, visible.length)]);
  }

  const advance = useEffectEvent(() => {
    if (document.hidden || document.querySelector("dialog[open]")) return;
    const bounds = stage.current?.getBoundingClientRect();
    if (bounds && bounds.bottom > 100 && bounds.top < window.innerHeight - 100) step(1);
  });

  useEffect(() => {
    if (!touring || inspecting || visible.length < 2 || view === "列表") return;
    const timer = window.setInterval(() => advance(), 3400);
    return () => window.clearInterval(timer);
  }, [touring, inspecting, visible.length, view]);

  function inspect(card: Cartridge) {
    setTouring(false);
    select(card);
    setInspecting(true);
  }
  function closeSearch() {
    setDrawn(null);
    setQuery("");
    setSearchOpen(false);
  }

  return (
    <>
      <div className={styles.tools} onPointerDown={() => setTouring(false)}>
        <div className={styles.generations} role="group" aria-label="卡带世代">
          {generations.map((label, i) => (
            <button
              type="button"
              key={label}
              aria-pressed={generation === i}
              onClick={() => {
                setDrawn(null);
                setGeneration(i);
                setTouring(false);
              }}
            >
              {label}
              {i > 0 && (
                <span>{cartridgeCounts[i as keyof typeof cartridgeCounts]}</span>
              )}
            </button>
          ))}
        </div>
        <div className={styles.switcher} role="group" aria-label="展示方式">
          {views.map((label) => (
            <button
              type="button"
              key={label}
              aria-pressed={view === label}
              onClick={() => {
                setDrawn(null);
                updateSelection("view", viewKeys[label]);
                setTouring(false);
              }}
            >
              {label === "星轨" && <span className={styles.star} aria-hidden="true" />}
              {label}
            </button>
          ))}
        </div>
        <div className={styles.utilities}>
          {current && <Keepsake card={current} />}
          <button
            className={styles.find}
            type="button"
            aria-expanded={searchOpen || view === "列表"}
            aria-label="搜索卡带"
            onClick={() => {
              if (searchOpen && view !== "列表") {
                closeSearch();
                return;
              }
              setSearchOpen(true);
              requestAnimationFrame(() => search.current?.focus());
            }}
          >
            <span aria-hidden="true" />
          </button>
        </div>
      </div>
      {(searchOpen || view === "列表") && (
        <div className={styles.search}>
          <input
            ref={search}
            type="search"
            aria-label="搜索游戏名称或卡带编号"
            placeholder="搜索游戏名称或卡带编号"
            value={query}
            onChange={(e) => {
              setDrawn(null);
              setQuery(e.target.value);
              setTouring(false);
              setSearchOpen(true);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") closeSearch();
            }}
          />
          <span role="status">{visible.length} 枚</span>
          {view !== "列表" && (
            <button type="button" onClick={closeSearch}>
              取消
            </button>
          )}
        </div>
      )}
      {!current ? (
        <div className={styles.empty}>
          <p>没找到匹配的卡带</p>
          <button
            type="button"
            onClick={() => {
              setGeneration(0);
              setQuery("");
            }}
          >
            查看全部
          </button>
        </div>
      ) : view !== "列表" ? (
        <section
          className={styles.stage}
          aria-label={view + "展台"}
          ref={stage}
          data-layout={view}
          style={{ "--cover": `url("${sitePath(current.image)}")` } as CSSProperties}
        >
          <div
            className={styles.scene}
            onPointerDown={() => setTouring(false)}
            onWheel={() => setTouring(false)}
            onFocus={() => setTouring(false)}
          >
            <div
              className={styles.glow}
              key={"glow:" + current.id}
              aria-hidden="true"
            />
            <span className={styles.edition} data-shell={current.generation}>
              {current.generation === 1 ? "一代黑卡" : "二代红卡"}
            </span>
            <span className={styles.counter}>
              <b>{String(index + 1).padStart(2, "0")}</b> /{" "}
              {String(visible.length).padStart(2, "0")}
            </span>
            <Turntable
              key={visible.map((card) => card.id).join(",")}
              view={view}
              cards={visible}
              index={index}
              drawn={drawn === current.id}
              select={(card) => {
                setTouring(false);
                select(card);
              }}
              inspect={inspect}
            />
          </div>
          <div className={styles.dock}>
            {view !== "星轨" && visible.length > 1 && (
              <div className={styles.dial} role="group" aria-label="快速选卡">
                {visible.map((card, i) => (
                  <button
                    type="button"
                    key={card.id}
                    aria-label={"转到" + card.title}
                    aria-pressed={index === i}
                    onClick={() => {
                      setTouring(false);
                      select(card);
                    }}
                  >
                    <span
                      style={{ backgroundImage: `url("${sitePath(card.image)}")` }}
                    />
                  </button>
                ))}
              </div>
            )}
            <div className={styles.caption}>
              <button
                type="button"
                className={styles.prev}
                aria-label="上一张卡带"
                disabled={visible.length === 1}
                onClick={() => {
                  setTouring(false);
                  step(-1);
                }}
              />
              <div className={styles.title} aria-live="polite" aria-atomic="true">
                <h2 key={current.id}>{current.title}</h2>
                <p>
                  {current.region && <span>{current.region}</span>}
                  <code>{current.code}</code>
                </p>
              </div>
              <button
                type="button"
                className={styles.next}
                aria-label="下一张卡带"
                disabled={visible.length === 1}
                onClick={() => {
                  setTouring(false);
                  step(1);
                }}
              />
            </div>
            <div className={styles.actions}>
              <button
                type="button"
                className={styles.inspect}
                onClick={() => inspect(current)}
              >
                <span aria-hidden="true" />
                360° 检视
              </button>
              {visible.length > 1 && (
                <button type="button" className={styles.draw} onClick={draw}>
                  <svg
                    key={drawn ?? "idle"}
                    viewBox="0 0 24 24"
                    width="20"
                    height="20"
                    fill="currentColor"
                    aria-hidden="true"
                    data-rolled={!!drawn}
                  >
                    <rect
                      x="3"
                      y="3"
                      width="18"
                      height="18"
                      rx="5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                    />
                    <circle cx="8" cy="8" r="1.5" />
                    <circle cx="12" cy="12" r="1.5" />
                    <circle cx="16" cy="16" r="1.5" />
                    <circle cx="8" cy="16" r="1.5" />
                    <circle cx="16" cy="8" r="1.5" />
                  </svg>
                  抽一枚
                </button>
              )}
              {visible.length > 1 && (
                <button
                  type="button"
                  className={styles.play}
                  aria-pressed={touring}
                  onClick={() => setTouring(!touring)}
                >
                  <span aria-hidden="true" />
                  {touring ? "暂停巡展" : "自动巡展"}
                </button>
              )}
            </div>
          </div>
        </section>
      ) : (
        <ul
          className={styles.grid}
          data-view={view}
          aria-label={view + " · " + visible.length + " 枚卡带"}
        >
          {visible.map((card) => (
            <li key={card.id}>
              <button
                type="button"
                aria-label={"检视" + card.title}
                onPointerMove={lightCard}
                onPointerDown={lightCard}
                onClick={() => inspect(card)}
              >
                <span className={styles.surface}>
                  <GameCard card={card} />
                </span>
                <span className={styles.name}>{card.title}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {inspecting && current && (
        <Inspection
          key={current.id}
          card={current}
          close={() => setInspecting(false)}
        />
      )}
    </>
  );
}
