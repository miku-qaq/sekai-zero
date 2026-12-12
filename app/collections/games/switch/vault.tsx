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
import { Turntable } from "./turntable";
import { wrap } from "./track";
import { createCartridgeDraw, type DrawResult } from "@/lib/cartridge-draw";
import { lightCard } from "./card-light";
import { Inspection } from "./inspection";
import { CartridgeDraw } from "./cartridge-draw";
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

function updateSelection(changes: Partial<Record<"view" | "card" | "draw", string>>) {
  const url = new URL(location.href);
  for (const [key, value] of Object.entries(changes)) {
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  }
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
  const [reserve] = useState(createCartridgeDraw);
  const pending = useRef<ReturnType<typeof reserve> | null>(null);
  const [drawn, setDrawn] = useState<DrawResult | "spinning" | null>(null);
  const spinning = drawn === "spinning";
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
  const winner =
    drawn && drawn !== "spinning" && drawn.card.id === current?.id ? drawn : null;
  function select(card: Cartridge) {
    setDrawn(null);
    updateSelection({ card: card.id });
  }
  function startDraw() {
    if (!visible.length) return;
    pending.current = null;
    setTouring(false);
    if (view === "列表" || params.has("draw")) {
      updateSelection({
        draw: "",
        ...(view === "列表" ? { view: viewKeys.星轨 } : {}),
      });
    }
    setDrawn("spinning");
  }
  function choice() {
    pending.current ??= reserve(visible);
    return pending.current;
  }
  function finishDraw() {
    if (!spinning || !current) return;
    const result = choice().commit();
    setDrawn(result);
    updateSelection({ card: result.card.id });
  }
  const startFromLink = useEffectEvent(startDraw);
  const drawLink = params.get("draw") === "1";
  useEffect(() => {
    if (!drawLink) return;
    const next = requestAnimationFrame(() => startFromLink());
    return () => cancelAnimationFrame(next);
  }, [drawLink]);
  useEffect(() => {
    if (!drawn) return;
    function cancel(event: KeyboardEvent) {
      if (event.key === "Escape") setDrawn(null);
    }
    window.addEventListener("keydown", cancel);
    return () => window.removeEventListener("keydown", cancel);
  }, [drawn]);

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
      <header className={styles.heading}>
        <h1>
          <span>Switch</span> 卡带展示柜
        </h1>
        <p>
          <b>{cartridges.length}</b> 枚
        </p>
        <CartridgeDraw
          spinning={spinning}
          disabled={!visible.length}
          onClick={spinning ? finishDraw : startDraw}
        />
      </header>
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
                updateSelection({ view: viewKeys[label] });
                setTouring(false);
              }}
            >
              {label === "星轨" && <span className={styles.star} aria-hidden="true" />}
              {label}
            </button>
          ))}
        </div>
        <div className={styles.utilities}>
          {current && (
            <div inert={spinning} className={styles.poster}>
              <Keepsake card={current} />
            </div>
          )}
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
              setDrawn(null);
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
          data-draw={spinning ? "spinning" : winner ? "won" : "idle"}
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
            {winner && <span className={styles.prize}>本次抽中</span>}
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
              drawn={!!winner}
              spinning={spinning}
              choose={() => visible.indexOf(choice().card)}
              finish={finishDraw}
              select={(card) => {
                setTouring(false);
                select(card);
              }}
              inspect={inspect}
            />
          </div>
          <div className={styles.dock}>
            {view !== "星轨" && visible.length > 1 && (
              <div
                className={styles.dial}
                inert={spinning}
                role="group"
                aria-label="快速选卡"
              >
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
                disabled={spinning || visible.length === 1}
                onClick={() => {
                  setTouring(false);
                  step(-1);
                }}
              />
              <div className={styles.title} aria-live="polite" aria-atomic="true">
                {spinning ? (
                  <>
                    <h2>今天玩什么？</h2>
                    <p className={styles.rolling} aria-label="正在抽卡">
                      <i />
                      <i />
                      <i />
                    </p>
                  </>
                ) : (
                  <>
                    <h2 key={current.id}>
                      {winner && <span className={styles.audible}>抽中</span>}
                      {current.title}
                    </h2>
                    <p>
                      {winner ? (
                        winner.remaining ? (
                          "本轮还剩 " + winner.remaining + " 枚"
                        ) : (
                          "本轮已抽完"
                        )
                      ) : (
                        <>
                          {current.region && <span>{current.region}</span>}
                          <code>{current.code}</code>
                        </>
                      )}
                    </p>
                  </>
                )}
              </div>
              <button
                type="button"
                className={styles.next}
                aria-label="下一张卡带"
                disabled={spinning || visible.length === 1}
                onClick={() => {
                  setTouring(false);
                  step(1);
                }}
              />
            </div>
            <div className={styles.actions}>
              {spinning ? (
                <button
                  type="button"
                  className={styles.play}
                  onClick={() => setDrawn(null)}
                >
                  取消抽卡
                </button>
              ) : winner ? (
                <>
                  {visible.length > 1 && (
                    <button type="button" className={styles.play} onClick={startDraw}>
                      再抽一次
                    </button>
                  )}
                  <button
                    type="button"
                    className={styles.inspect}
                    onClick={() => setDrawn(null)}
                  >
                    就玩这款
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className={styles.inspect}
                    onClick={() => inspect(current)}
                  >
                    <span aria-hidden="true" />
                    360° 检视
                  </button>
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
                </>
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
