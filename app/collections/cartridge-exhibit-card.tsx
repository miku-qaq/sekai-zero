import { cartridgeCounts, cartridgePath, cartridges } from "@/content/cartridges";
import { CollectionLink } from "./collection-link";
import { GameCard } from "./games/switch/cartridge";
import styles from "./games.module.css";

const covers = ["fire-emblem-engage", "mario-kart-world", "splatoon-3"].map((id) =>
  cartridges.find((card) => card.id === id),
);

export function CartridgeExhibitCard({ featured = false }: { featured?: boolean }) {
  return (
    <CollectionLink
      href={cartridgePath}
      className={featured ? `${styles.vault} ${styles.featured}` : styles.vault}
    >
      <div className={styles.caption}>
        <strong>Switch 卡带展示柜</strong>
        <small>
          {featured
            ? `${cartridges.length} 枚卡带 · 360° 检视`
            : `一代 ${cartridgeCounts[1]} 枚 · 二代 ${cartridgeCounts[2]} 枚`}
        </small>
      </div>
      <span className={styles.fan} aria-hidden="true">
        {covers.map(
          (card) =>
            card && (
              <span key={card.id}>
                <GameCard card={card} />
              </span>
            ),
        )}
      </span>
      {featured && <span className={styles.arrow} aria-hidden="true" />}
    </CollectionLink>
  );
}
