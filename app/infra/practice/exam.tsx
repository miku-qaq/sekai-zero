"use client";
import { useState, useSyncExternalStore } from "react";
import { levels, type ExamLevel } from "@/content/infra/practice";
import {
  answered,
  correct,
  decodeAttempt,
  freshAttempt,
  questions,
  type Attempt,
} from "@/lib/infra-exam";
import { sitePath } from "@/lib/site-path";
import styles from "./practice.module.css";

const changed = "miku-infra-exam-change";
const fallback = new Map<string, string>();
const levelKey = "miku-infra-exam-level-v1";
let tabLevel: ExamLevel | undefined;
function subscribe(notify: () => void) {
  window.addEventListener("storage", notify);
  window.addEventListener(changed, notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener(changed, notify);
  };
}
function snapshot(key: string) {
  if (fallback.has(key)) return fallback.get(key)!;
  try {
    return localStorage.getItem(key) || "";
  } catch {
    return "";
  }
}
function selectedLevel(): ExamLevel {
  if (tabLevel) return tabLevel;
  try {
    const saved = sessionStorage.getItem(levelKey);
    return levels.find((level) => level === saved) ?? "基础";
  } catch {
    return "基础";
  }
}
export function Exam() {
  const level = useSyncExternalStore(
    subscribe,
    selectedLevel,
    () => "基础" as ExamLevel,
  );
  const [ephemeral, setEphemeral] = useState(false);
  const key = "miku-infra-exam-v1-" + level;
  const value = useSyncExternalStore(
    subscribe,
    () => snapshot(key),
    () => "",
  );
  const attempt = decodeAttempt(value, level);
  const paper = questions(level, attempt);
  const done = paper.filter((q) => answered(q, attempt.answers[q.id])).length;
  const mistakes = paper.filter((q) => !correct(q, attempt));
  function update(edit: (old: Attempt) => Attempt) {
    const next = edit(decodeAttempt(snapshot(key), level));
    const raw = JSON.stringify({ version: 1, ...next });
    try {
      localStorage.setItem(key, raw);
      fallback.delete(key);
      setEphemeral(false);
    } catch {
      fallback.set(key, raw);
      setEphemeral(true);
    }
    window.dispatchEvent(new Event(changed));
  }
  return (
    <div className={styles.exam}>
      <div className={styles.examHead}>
        <label htmlFor="exam-level">试卷难度</label>
        <select
          id="exam-level"
          value={level}
          onChange={(e) => {
            tabLevel = e.target.value as ExamLevel;
            try {
              sessionStorage.setItem(levelKey, tabLevel);
            } catch {
              // This tab can still select a level when browser storage is unavailable.
            }
            window.dispatchEvent(new Event(changed));
          }}
        >
          {levels.map((l) => (
            <option key={l}>{l}</option>
          ))}
        </select>
        <span>
          {attempt.form.toUpperCase()} 卷 · {attempt.only ? "错题复练" : "标准测验"} ·{" "}
          {paper.length} 题
        </span>
      </div>
      <p className={styles.meta}>
        {ephemeral
          ? "浏览器存储不可用，当前答卷保留在此标签页。"
          : "答卷在当前浏览器自动保存。"}{" "}
        数值题填写数字，误差限为 0.000001。
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          update((old) => {
            const active = questions(level, old);
            return active.every((q) => answered(q, old.answers[q.id]))
              ? { ...old, submitted: true }
              : old;
          });
        }}
      >
        {paper.map((q, i) => (
          <fieldset key={q.id} className={styles.question} disabled={attempt.submitted}>
            <legend>
              <span>
                {i + 1} / {q.area}
              </span>
              {q.prompt}
            </legend>
            {q.options ? (
              <div className={styles.options}>
                {q.options.map((label, j) => (
                  <label key={label}>
                    <input
                      type="radio"
                      name={q.id}
                      value={j}
                      checked={attempt.answers[q.id] === String(j)}
                      onChange={() =>
                        update((old) =>
                          old.submitted
                            ? old
                            : {
                                ...old,
                                answers: { ...old.answers, [q.id]: String(j) },
                              },
                        )
                      }
                    />
                    {label}
                  </label>
                ))}
              </div>
            ) : (
              <label className={styles.numeric}>
                你的答案{q.unit && "（" + q.unit + "）"}
                <input
                  type="text"
                  maxLength={96}
                  value={attempt.answers[q.id] ?? ""}
                  onChange={(e) => {
                    const raw = e.target.value;
                    update((old) =>
                      old.submitted
                        ? old
                        : { ...old, answers: { ...old.answers, [q.id]: raw } },
                    );
                  }}
                />
              </label>
            )}
            {attempt.submitted && (
              <div className={styles.explanation}>
                <strong>
                  {correct(q, attempt) ? "答对" : "需复习"} ·{" "}
                  {q.options ? q.options[q.answer] : q.answer + " " + (q.unit ?? "")}
                </strong>
                <p>{q.explanation}</p>
                <a href={sitePath("/infra/course/" + q.lesson + "/")}>回到对应课程</a>
              </div>
            )}
          </fieldset>
        ))}
        <div className={styles.score} role="status">
          {attempt.submitted ? (
            <strong>
              得分 {paper.length - mistakes.length} / {paper.length}（
              {Math.round((100 * (paper.length - mistakes.length)) / paper.length)}%）
            </strong>
          ) : (
            <>
              已作答 {done} / {paper.length}
            </>
          )}
        </div>
        {!attempt.submitted ? (
          <button type="submit" disabled={done !== paper.length}>
            交卷评分
          </button>
        ) : (
          <div className={styles.actions}>
            {!!mistakes.length && (
              <button
                type="button"
                onClick={() =>
                  update((old) => ({
                    ...freshAttempt(old.form),
                    only: questions(level, old)
                      .filter((q) => !correct(q, old))
                      .map((q) => q.id),
                  }))
                }
              >
                重做错题
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                update((old) => freshAttempt(old.form === "a" ? "b" : "a"))
              }
            >
              换一套完整试卷
            </button>
          </div>
        )}
      </form>
    </div>
  );
}
