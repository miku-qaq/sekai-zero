import { astralExhibit as exhibit } from "@/content/astral-miku";
import { hardwareExhibits, rogExhibitCount } from "@/content/hardware-exhibits";
import { CollectionLink } from "./collection-link";
import { ModelImage } from "./model-image";
import styles from "./astral-exhibit.module.css";

export function AstralExhibitCard() {
  return (
    <div className={styles.card}>
      <div className={styles.copy}>
        <p className={styles.kind}>硬件 3D 收藏馆</p>
        <h2>
          RO姬 × 初音未来{" "}
          <span>
            {rogExhibitCount} 件联名硬件与 {hardwareExhibits.length - rogExhibitCount}{" "}
            件日常收藏
          </span>
        </h2>
        <CollectionLink className={styles.enter} href="/collections/models/">
          进入三维展厅 →
        </CollectionLink>
      </div>
      <CollectionLink
        href={exhibit.path}
        className={styles.picture}
        aria-label="打开夜神 RTX 5080 双人背板 3D 展柜"
      >
        <ModelImage
          slug="astral-miku"
          alt=""
          sizes="(max-width: 650px) calc(100vw - 40px), (max-width: 1330px) 58vw, 756px"
          loading="lazy"
        />
      </CollectionLink>
    </div>
  );
}
