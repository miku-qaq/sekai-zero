"use client";
import { useState } from "react";
import { predictions } from "@/content/infra/predictions";
import { sitePath } from "@/lib/site-path";
import styles from "./infra.module.css";

export function PredictionLab() {
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const card = predictions[index];
  function advance() {
    setSelected(null);
    setIndex((index + 1) % predictions.length);
  }
  return (
    <section className={styles.challenge} aria-labelledby="challenge-title">
      <div>
        <p className={styles.kicker}>随堂挑战 · {card.topic}</p>
        <h2 id="challenge-title">先猜，再验算</h2>
        <p>{card.question}</p>
      </div>
      <div>
        <div className={styles.choices} role="group" aria-label="选择你的答案">
          {card.options.map((option, i) => (
            <button
              key={option}
              type="button"
              aria-pressed={selected === i}
              onClick={() => setSelected(i)}
            >
              {option}
            </button>
          ))}
        </div>
        <div role="status" aria-live="polite">
          {selected !== null && (
            <p>
              <strong>{selected === card.answer ? "算对了。" : "一起算一遍。"}</strong>{" "}
              {card.explanation}{" "}
              <a href={sitePath("/infra/course/" + card.lesson + "/")}>看完整推导</a>
            </p>
          )}
        </div>
        <button type="button" className={styles.nextChallenge} onClick={advance}>
          换一道题 <span aria-hidden="true">→</span>
        </button>
      </div>
    </section>
  );
}
