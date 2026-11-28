"use client";

import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  blankRecord,
  decodeProgress,
  loadNotebook,
  writeNotebook,
  type ProgressEdit,
  progressPrefix,
  readingStates,
  type Reading,
} from "@/lib/infra-progress";
import { sitePath } from "@/lib/site-path";
import styles from "./infra.module.css";

const changedEvent = progressPrefix + "changed";
const unavailable = "storage-unavailable";
const read = () => {
  try {
    const storage = window.localStorage;
    try {
      return JSON.stringify(loadNotebook(storage).data);
    } catch (error) {
      if (error instanceof DOMException) throw error;
      const backup: Record<string, string | null> = {};
      for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);
        if (key?.startsWith(progressPrefix)) backup[key] = storage.getItem(key);
      }
      return JSON.stringify({ damagedEntries: backup });
    }
  } catch {
    return unavailable;
  }
};
const hydration = "storage-hydrating";
const readServer = () => hydration;
function subscribe(fn: () => void) {
  const changed = (e: StorageEvent) => {
    if (e.key === null || e.key.startsWith(progressPrefix)) fn();
  };
  window.addEventListener("storage", changed);
  window.addEventListener(changedEvent, fn);
  return () => {
    window.removeEventListener("storage", changed);
    window.removeEventListener(changedEvent, fn);
  };
}
const readLabel = { new: "未开始", learning: "正在学习", read: "已阅读" };
function useProgress() {
  const raw = useSyncExternalStore(subscribe, read, readServer);
  const [message, setMessage] = useState("");
  const data = useMemo(() => {
    try {
      return decodeProgress(raw);
    } catch {
      return null;
    }
  }, [raw]);
  function save(edit: ProgressEdit, notice = "已保存到本机") {
    try {
      writeNotebook(window.localStorage, edit);
      window.dispatchEvent(new Event(changedEvent));
      setMessage(notice);
    } catch {
      setMessage("写入失败，请检查浏览器存储权限和剩余空间。");
    }
  }
  return {
    data,
    save,
    setMessage,
    message: data
      ? message
      : raw === hydration
        ? "正在读取本机进度…"
        : raw === unavailable
          ? "浏览器阻止了本地存储。"
          : "本地进度格式无法读取，请保留原始备份。",
    raw,
  };
}

export function CourseProgress({ id }: { id: string }) {
  const { data, save, message } = useProgress();
  const record = data?.courses[id] ?? blankRecord;
  return (
    <fieldset className={styles.progressFields} disabled={!data}>
      <legend>我的课程进度</legend>
      <label>
        阅读状态{" "}
        <select
          value={record.reading}
          onChange={(e) =>
            save({
              kind: "course",
              id,
              field: "reading",
              value: e.target.value as Reading,
            })
          }
        >
          {readingStates.map((s) => (
            <option key={s} value={s}>
              {readLabel[s]}
            </option>
          ))}
        </select>
      </label>
      <div className={styles.checks}>
        {(
          [
            ["exercise", "已完成练习"],
            ["lab", "已完成实验"],
            ["mastered", "已掌握"],
            ["review", "需要复习"],
          ] as const
        ).map(([field, label]) => (
          <label key={field}>
            <input
              type="checkbox"
              checked={record[field]}
              onChange={(e) =>
                save({ kind: "course", id, field, value: e.target.checked })
              }
            />
            {label}
          </label>
        ))}
      </div>
      <small role="status">{message || "阅读、动手和掌握程度可分别记录。"}</small>
    </fieldset>
  );
}
export function PaperProgress({ id }: { id: string }) {
  const { data, save, message } = useProgress();
  return (
    <label className={styles.paperProgress}>
      我的阅读状态{" "}
      <select
        disabled={!data}
        value={data?.papers[id] ?? "new"}
        onChange={(e) => {
          save({ kind: "paper", id, value: e.target.value as Reading });
        }}
      >
        {readingStates.map((s) => (
          <option key={s} value={s}>
            {s === "learning" ? "在读" : readLabel[s]}
          </option>
        ))}
      </select>
      <small role="status">{message}</small>
    </label>
  );
}
export function ProgressDashboard({
  courses,
}: {
  courses: { id: string; title: string; path?: string }[];
}) {
  const { data, save, message, setMessage, raw } = useProgress();
  const upload = useRef<HTMLInputElement>(null);
  const records = courses.map((c) => ({
    ...c,
    state: data?.courses[c.id] ?? blankRecord,
  }));
  const active = records.filter(
    (c) => c.state.reading === "learning" || c.state.review,
  );
  function download() {
    if (raw === unavailable || raw === hydration) return;
    const url = URL.createObjectURL(
      new Blob([data ? JSON.stringify(data, null, 2) : raw], {
        type: "application/json",
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "miku-infra-progress.json";
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function restore(file: File) {
    try {
      if (file.size > 500_000) throw new Error();
      const incoming = decodeProgress(await file.text());
      save({ kind: "import", value: incoming }, "已合并备份，已有学习记录已保留。");
    } catch {
      setMessage("导入失败。请选择本实验室导出的 JSON 文件（最大 500 KB）。");
    }
  }
  return (
    <section
      id="learning-progress"
      className={styles.dashboard}
      aria-labelledby="progress-title"
    >
      <div>
        <h2 id="progress-title">我的学习进度</h2>
        <p>进度保存在此浏览器。导出备份后，可在其他设备导入并合并记录。</p>
      </div>
      <div className={styles.summaryCounts}>
        {[
          [records.filter((c) => c.state.reading === "read").length, "已阅读"],
          [records.filter((c) => c.state.lab).length, "已完成实验"],
          [records.filter((c) => c.state.mastered).length, "已掌握"],
          [records.filter((c) => c.state.review).length, "待复习"],
        ].map(([n, label]) => (
          <div key={label}>
            <b>{n}</b>
            <span>{label}</span>
          </div>
        ))}
      </div>
      {active.length > 0 && (
        <ul className={styles.continueList}>
          {active.map((c) => (
            <li key={c.id}>
              <a href={sitePath(c.path ?? "/infra/course/" + c.id + "/")}>
                {c.title} · {c.state.review ? "待复习" : "继续学习"}
              </a>
            </li>
          ))}
        </ul>
      )}
      <div className={styles.actions}>
        <button disabled={raw === unavailable || raw === hydration} onClick={download}>
          导出进度
        </button>
        <button disabled={!data} onClick={() => upload.current?.click()}>
          导入进度
        </button>
        <input
          hidden
          type="file"
          accept=".json,application/json"
          ref={upload}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void restore(file);
          }}
        />
      </div>
      <p role="status">{message}</p>
    </section>
  );
}
