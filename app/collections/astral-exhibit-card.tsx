import { astralExhibit as exhibit } from "@/content/astral-miku";
import { hardwareExhibits, rogExhibitCount } from "@/content/hardware-exhibits";
import { CollectionLink } from "./collection-link";
import { ModelImage } from "./model-image";
import styles from "./astral-exhibit.module.css";

export function AstralExhibitCard({ inOpening = false }: { inOpening?: boolean }) {
  return (
    <section
      className={inOpening ? styles.card : `${styles.card} ${styles.banner}`}
      aria-label="硬件 3D 收藏馆"
    >
      <CollectionLink
        href={exhibit.path}
        className={styles.picture}
        aria-label="打开夜神 RTX 5080 双人背板 3D 展柜"
      >
        <ModelImage
          slug="astral-miku"
          alt="RO姬与初音未来同框的夜神 RTX 5080 背板"
          sizes="(max-width: 840px) calc(100vw - 40px), (max-width: 1330px) 52vw, 655px"
          loading="eager"
        />
        <span>
          夜神 RTX 5080 <span aria-hidden="true">↗</span>
        </span>
      </CollectionLink>
      <div className={styles.copy}>
        <div>
          <h2>硬件 3D 收藏馆</h2>
          <p>
            {rogExhibitCount} 件 RO姬 × 初音未来联名硬件，
            {hardwareExhibits.length - rogExhibitCount} 件日常设备。
          </p>
        </div>
        <CollectionLink className={styles.enter} href="/collections/models/">
          进入三维展厅 <span aria-hidden="true">→</span>
        </CollectionLink>
      </div>
    </section>
  );
}
