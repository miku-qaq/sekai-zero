"use client";

import { useEffect, useRef, useState } from "react";
import { sitePath } from "@/lib/site-path";
import styles from "./infra.module.css";

interface Result {
  kind: string;
  title: string;
  context: string;
  path: string;
}
export function Search({ items }: { items: Result[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  function open() {
    if (!dialog.current?.open) dialog.current?.showModal();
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
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = items.filter((item) =>
    words.every((w) =>
      (item.title + " " + item.kind + " " + item.context).toLowerCase().includes(w),
    ),
  );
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
        onClose={() => setQuery("")}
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
            placeholder="试试 GEMM、访存或专家并行"
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <p role="status">
          {matches.length
            ? matches.length + " 条匹配"
            : "没有匹配项，试试课程标题、英文术语或论文名称。"}
        </p>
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
