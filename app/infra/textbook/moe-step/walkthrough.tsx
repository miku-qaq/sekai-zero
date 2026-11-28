import { Fragment } from "react";
import { moeFrames } from "@/content/infra/moe-walkthrough";
import styles from "../textbook.module.css";

export function Walkthrough() {
  return (
    <fieldset className={styles.walkthrough}>
      <legend>选择训练步阶段</legend>
      <div className={styles.steps}>
        {moeFrames.map((frame, i) => {
          const id = "moe-stage-" + (i + 1);
          return (
            <Fragment key={id}>
              <input
                type="radio"
                name="moe-stage"
                id={id}
                className={styles.stepChoice}
                defaultChecked={i === 0}
                aria-controls={id + "-panel"}
              />
              <label className={styles.stepTab} htmlFor={id}>
                {i + 1} · {frame.title}
              </label>
              <section
                id={id + "-panel"}
                className={styles.stepPanel}
                aria-labelledby={id + "-title"}
              >
                <h3 id={id + "-title"} className={styles.stepTitle}>
                  第 {i + 1} 步 · {frame.title}
                </h3>
                <div className={styles.machine}>
                  {[frame.left, frame.right].map((v, rank) => (
                    <div className={styles.rankState} key={rank}>
                      <h4>rank {rank}</h4>
                      <pre>{v}</pre>
                    </div>
                  ))}
                </div>
                <p>{frame.invariant}</p>
              </section>
            </Fragment>
          );
        })}
      </div>
    </fieldset>
  );
}
