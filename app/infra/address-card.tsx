"use client";

import { type CSSProperties, useState } from "react";
import { lessonPath } from "@/content/infra/catalog";
import { sitePath } from "@/lib/site-path";
import styles from "./lab-cover.module.css";

export function AddressCard() {
  const [index, setIndex] = useState(1);
  const address = (0x1000 + index * 4).toString(16).toUpperCase();

  return (
    <fieldset className={styles.exercise}>
      <legend>选一个元素，看看它的地址。</legend>
      <div className={styles.example}>
        <div
          className={styles.array}
          role="group"
          aria-label="选择数组元素"
          style={{ "--cell": index } as CSSProperties}
        >
          {[0, 1, 2, 3].map((i) => (
            <label key={i}>
              <input
                type="radio"
                name="array-element"
                value={i}
                checked={index === i}
                onChange={() => setIndex(i)}
              />
              <span>x[{i}]</span>
            </label>
          ))}
        </div>
        <output aria-live="polite">
          0x1000 + {index} × 4 B = <b>0x{address}</b>
        </output>
      </div>
      <div className={styles.explanation}>
        <p>
          假设数组从 0x1000 开始，每个 <code>int32_t</code> 占 4 字节。
        </p>
        <a href={sitePath(lessonPath("pointers"))}>
          读指针与地址这课 <span aria-hidden="true">↗</span>
        </a>
      </div>
    </fieldset>
  );
}
