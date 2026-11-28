"use client";

import { useEffect, useState } from "react";
import { sitePath } from "@/lib/site-path";
import styles from "./textbook.module.css";

interface Entry {
  id: string;
  title: string;
  question: string;
  concepts: string[];
  volume: string;
  path?: string;
}
export function TopicIndex({
  entries,
  groups,
}: {
  entries: Entry[];
  groups: { id: string; title: string }[];
}) {
  const [query, setQuery] = useState("");
  const [volume, setVolume] = useState("");
  useEffect(() => {
    const sync = () =>
      setQuery(new URLSearchParams(window.location.search).get("q") ?? "");
    sync();
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = entries.filter(
    (e) =>
      (!volume || e.volume === volume) &&
      words.every((w) =>
        [e.title, e.question, e.id, ...e.concepts].join(" ").toLowerCase().includes(w),
      ),
  );
  return (
    <div>
      <div className={styles.filters}>
        <label>
          知识点或技术标题
          <input
            type="search"
            value={query}
            placeholder="例如 梯度归约、MoE、缓存"
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <label>
          教材分册
          <select value={volume} onChange={(e) => setVolume(e.target.value)}>
            <option value="">全部分册</option>
            {groups.map((v) => (
              <option key={v.id} value={v.id}>
                {v.title}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p role="status">
        {matches.length
          ? `找到 ${matches.length} 篇课文`
          : "没有匹配的课文，可以缩短关键词或更换分册。"}
      </p>
      {groups.map((g) => {
        const rows = matches.filter((e) => e.volume === g.id);
        return (
          rows.length > 0 && (
            <details
              className={styles.indexGroup}
              key={g.id + "-" + Boolean(query || volume)}
              open={Boolean(query || volume)}
            >
              <summary>
                {g.title} <small>{rows.length} 篇</small>
              </summary>
              <ul>
                {rows.map((e) => (
                  <li key={e.id}>
                    <a href={sitePath(e.path ?? "/infra/course/" + e.id + "/")}>
                      {e.title}
                    </a>
                    <span>{e.concepts.join(" · ")}</span>
                  </li>
                ))}
              </ul>
            </details>
          )
        );
      })}
    </div>
  );
}
