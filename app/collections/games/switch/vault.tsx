"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { cartridges, cartridgeCounts, type Cartridge } from "@/content/cartridges";
import { Cover, GameCard } from "./cartridge";
import { Turntable, wrap } from "./turntable";
import { Inspection } from "./inspection";
import styles from "./vault.module.css";

const views = ["转盘", "阵列", "画廊", "列表"] as const;
const generations = ["全部", "一代", "二代"] as const;
const defaultId = "splatoon-3";

function readSelection() {
  return new URLSearchParams(location.search).get("card") || defaultId;
}

function subscribe(listener: () => void) {
  window.addEventListener("popstate", listener);
  window.addEventListener("cartridge-change", listener);
  return () => {
    window.removeEventListener("popstate", listener);
    window.removeEventListener("cartridge-change", listener);
  };
}

function select(card: Cartridge) {
  const url = new URL(location.href);
  url.searchParams.set("card", card.id);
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
  const [view, setView] = useState<(typeof views)[number]>("转盘");
  const [generation, setGeneration] = useState(0);
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [inspecting, setInspecting] = useState(false);
  const search = useRef<HTMLInputElement>(null);
  const selection = useSyncExternalStore(subscribe, readSelection, () => defaultId);
  const visible = cartridges.filter(
    (card) => (!generation || card.generation === generation) && matches(card, query),
  );
  const index = Math.max(
    0,
    visible.findIndex((card) => card.id === selection),
  );
  const current = visible[index];
  const wheel = view === "转盘";

  function inspect(card: Cartridge) {
    select(card);
    setInspecting(true);
  }
  function step(amount: number) {
    select(visible[wrap(index + amount, visible.length)]);
  }
  function closeSearch() {
    setQuery("");
    setSearchOpen(false);
  }

  return (
    <>
      <div className={styles.tools}>
        <div className={styles.generations} role="group" aria-label="卡带世代">
          {generations.map((label, i) => (
            <button
              type="button"
              key={label}
              aria-pressed={generation === i}
              onClick={() => setGeneration(i)}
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
              onClick={() => setView(label)}
            >
              {label}
            </button>
          ))}
        </div>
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
      {(searchOpen || view === "列表") && (
        <div className={styles.search}>
          <input
            ref={search}
            type="search"
            aria-label="搜索游戏名称或卡带编号"
            placeholder="搜索游戏名称或卡带编号"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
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
      ) : wheel ? (
        <section className={styles.stage} aria-label="转盘展台">
          <Turntable
            key={visible.map((card) => card.id).join(",")}
            cards={visible}
            index={index}
            select={select}
            inspect={inspect}
          />
          <div className={styles.dial} role="group" aria-label="快速选卡">
            {visible.map((card, i) => (
              <button
                type="button"
                key={card.id}
                aria-label={"转到" + card.title}
                aria-pressed={index === i}
                onClick={() => select(card)}
                data-shell={card.generation}
              />
            ))}
          </div>
          <div className={styles.caption}>
            <button
              type="button"
              className={styles.prev}
              aria-label="上一张卡带"
              disabled={visible.length === 1}
              onClick={() => step(-1)}
            />
            <div className={styles.title} aria-live="polite" aria-atomic="true">
              <h2>{current.title}</h2>
              <p>
                <span>
                  {index + 1} / {visible.length}
                </span>
                {current.region && <span>{current.region}</span>}
                <code>{current.code}</code>
              </p>
            </div>
            <button
              type="button"
              className={styles.next}
              aria-label="下一张卡带"
              disabled={visible.length === 1}
              onClick={() => step(1)}
            />
          </div>
          <button
            type="button"
            className={styles.inspect}
            onClick={() => inspect(current)}
          >
            360° 检视
          </button>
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
                onClick={() => inspect(card)}
              >
                {view === "画廊" ? <Cover card={card} /> : <GameCard card={card} />}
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
