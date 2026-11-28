"use client";

import { useEffect, useRef, useState } from "react";
import { sitePath } from "@/lib/site-path";
import styles from "./infra.module.css";

declare const __INFRA_SEARCH_INDEX_PATH__: string;

interface Result {
  kind: string;
  title: string;
  context: string;
  path: string;
}
export function Search() {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [visible, setVisible] = useState(false);
  const [items, setItems] = useState<Result[] | null>(null);
  const [failed, setFailed] = useState(false);
  function open() {
    if (!dialog.current?.open) {
      setQuery("");
      setFailed(false);
      dialog.current?.showModal();
    }
    setVisible(true);
    input.current?.focus();
  }
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        open();
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  useEffect(() => {
    if (!visible || items || failed) return;
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(sitePath(__INFRA_SEARCH_INDEX_PATH__), {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Search index unavailable");
        const index: Result[] = await response.json();
        if (!Array.isArray(index)) throw new Error("Invalid search index");
        if (!controller.signal.aborted) setItems(index);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    void load();
    return () => controller.abort();
  }, [visible, items, failed]);
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches =
    visible && items
      ? items.filter((item) =>
          words.every((w) =>
            (item.title + " " + item.kind + " " + item.context)
              .toLowerCase()
              .includes(w),
          ),
        )
      : [];
  return (
    <>
      <button
        className={styles.searchButton}
        aria-haspopup="dialog"
        aria-keyshortcuts="Control+k Meta+k"
        title="搜索（Ctrl / ⌘ K）"
        onClick={open}
      >
        <span aria-hidden="true">⌕</span> 搜索
      </button>
      <dialog
        ref={dialog}
        className={styles.dialog}
        aria-labelledby="infra-search-title"
        onClose={(event) => {
          // A queued native close event may arrive after the keyboard shortcut reopens the dialog.
          if (event.currentTarget.open) return;
          setQuery("");
          setVisible(false);
          setFailed(false);
        }}
      >
        <div className={styles.dialogTop}>
          <h2 id="infra-search-title">搜索教学中心</h2>
          <button onClick={() => dialog.current?.close()}>关闭</button>
        </div>
        <label>
          课程、实验、术语与论文
          <input
            ref={input}
            type="search"
            value={query}
            placeholder="试试 KV Cache、访存或专家并行"
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <p role="status">
          {failed
            ? "无法载入搜索索引。"
            : !items
              ? "正在载入搜索索引…"
              : matches.length
                ? matches.length + " 条匹配"
                : "没有匹配项，试试课程小节、英文术语或论文名称。"}
        </p>
        {failed && (
          <button
            type="button"
            onClick={() => {
              setFailed(false);
              input.current?.focus();
            }}
          >
            重新载入
          </button>
        )}
        <ul>
          {matches.map((i) => (
            <li key={i.path + i.kind}>
              <a href={sitePath(i.path)} onClick={() => dialog.current?.close()}>
                <small>{i.kind}</small>
                {i.title}
              </a>
            </li>
          ))}
        </ul>
      </dialog>
    </>
  );
}
