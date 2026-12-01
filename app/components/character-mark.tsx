import type { CSSProperties } from "react";
import { sitePath } from "@/lib/site-path";
import styles from "./character-mark.module.css";

const portraits = {
  "--miku-mark": `url("${sitePath("/artwork/stamps/miku.webp")}")`,
  "--elaina-mark": `url("${sitePath("/artwork/stamps/elaina.webp")}")`,
  "--bocchi-mark": `url("${sitePath("/artwork/stamps/bocchi.webp")}")`,
} as CSSProperties;

/** The early theme script selects the same portrait before hydration. */
export function CharacterMark() {
  return (
    <span className={styles.mark} style={portraits} aria-hidden="true">
      <span className={styles.portrait} />
      <span className={styles.pin}>
        <span className="brand-eyes">00</span>
      </span>
    </span>
  );
}
