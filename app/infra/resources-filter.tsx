"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import styles from "./resources.module.css";

export interface ResourceItem {
  anchor: string;
  searchText: string;
  topic: string;
}

export function ResourcesFilter({
  items,
  cards,
  searchLabel,
  example,
  topicLabel,
  allTopics,
  unit,
  compact = false,
}: {
  items: ResourceItem[];
  cards: ReactNode[];
  searchLabel: string;
  example: string;
  topicLabel: string;
  allTopics: string;
  unit: string;
  compact?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [topic, setTopic] = useState("");
  const list = useRef<HTMLDivElement>(null);
  const listId = useId();
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = items.map(
    (item) =>
      (!topic || topic === item.topic) &&
      words.every((word) => item.searchText.toLowerCase().includes(word)),
  );
  const count = matches.filter(Boolean).length;

  // A reference in the timeline, a paper, or the site search can point to a
  // currently filtered card. Reveal it before the browser follows that link.
  useEffect(() => {
    function reveal(hash: string) {
      const target = document.getElementById(hash.slice(1));
      if (target?.hidden && list.current?.contains(target)) {
        flushSync(() => {
          setQuery("");
          setTopic("");
        });
        return target;
      }
    }
    function followAnchor(event: MouseEvent) {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey
      )
        return;
      const link =
        event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(link instanceof HTMLAnchorElement) || !link.hash) return;
      const current = window.location;
      if (
        link.origin === current.origin &&
        link.pathname === current.pathname &&
        link.search === current.search
      ) {
        reveal(link.hash);
      }
    }
    function restoreHash() {
      reveal(window.location.hash)?.scrollIntoView();
    }
    document.addEventListener("click", followAnchor);
    window.addEventListener("hashchange", restoreHash);
    return () => {
      document.removeEventListener("click", followAnchor);
      window.removeEventListener("hashchange", restoreHash);
    };
  }, []);

  return (
    <>
      <div className={styles.toolbar}>
        <label className={styles.searchField}>
          <span>{searchLabel}</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-controls={listId}
            placeholder={example}
          />
        </label>
        <label>
          <span>{topicLabel}</span>
          <select
            value={topic}
            onChange={(event) => setTopic(event.target.value)}
            aria-controls={listId}
          >
            <option value="">{allTopics}</option>
            {Array.from(new Set(items.map((item) => item.topic))).map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
        <p className={styles.count} role="status">
          {count} {unit}
        </p>
      </div>
      {count === 0 && (
        <div className={styles.noResults}>
          <p>没有找到符合条件的条目。</p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setTopic("");
            }}
          >
            清除筛选
          </button>
        </div>
      )}
      <div
        className={compact ? styles.termGrid : styles.paperList}
        id={listId}
        ref={list}
      >
        {items.map((item, index) => (
          <div
            key={item.anchor}
            id={item.anchor}
            className={styles.result}
            hidden={!matches[index]}
          >
            {cards[index]}
          </div>
        ))}
      </div>
    </>
  );
}
