import Image from "next/image";
import type { Cartridge } from "@/content/cartridges";
import { sitePath } from "@/lib/site-path";
import styles from "./cartridge.module.css";

export function Cover({ card }: { card: Cartridge }) {
  return (
    <Image
      width={896}
      height={896}
      src={sitePath(card.image)}
      alt=""
      unoptimized
      draggable={false}
    />
  );
}

/** Front and edges share one scale, from shelf thumbnails to the large turntable. */
export function GameCard({ card }: { card: Cartridge }) {
  return (
    <span
      className={styles.cartridge}
      data-generation={card.generation}
      aria-hidden="true"
    >
      <span className={styles.depth} data-spine />
      <span className={styles.face}>
        <span className={styles.label}>
          <span className={styles.brand}>
            <span className={styles.joycons}>
              <i />
              <i />
            </span>
            <span>
              NINTENDO<b>SWITCH</b>
            </span>
            {card.generation === 2 && <strong>2</strong>}
          </span>
          <Cover card={card} />
          <span className={styles.code}>{card.code}</span>
        </span>
      </span>
    </span>
  );
}
