"use client";
import { useState } from "react";
import { moeFrames } from "@/content/infra/moe-walkthrough";
import styles from "../textbook.module.css";
export function Walkthrough() {
  const [index, setIndex] = useState(0);
  const frame = moeFrames[index];
  return (
    <div>
      <div role="group" className={styles.steps} aria-label="选择训练步阶段">
        {moeFrames.map((f, i) => (
          <button
            type="button"
            className={styles.stepTab}
            key={f.title}
            aria-pressed={i === index}
            onClick={() => setIndex(i)}
          >
            {i + 1} · {f.title}
          </button>
        ))}
      </div>
      <div aria-live="polite">
        <h3 className={styles.stepTitle}>
          第 {index + 1} 步 · {frame.title}
        </h3>
        <div className={styles.machine}>
          {[frame.left, frame.right].map((v, i) => (
            <section key={i}>
              <h3>rank {i}</h3>
              <pre>{v}</pre>
            </section>
          ))}
        </div>
        <p>{frame.invariant}</p>
      </div>
    </div>
  );
}
