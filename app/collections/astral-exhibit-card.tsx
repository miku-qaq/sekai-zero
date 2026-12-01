import { astralExhibit as exhibit } from "@/content/astral-miku";

import { CollectionLink } from "./collection-link";
import { ModelImage } from "./model-image";
import styles from "./astral-exhibit.module.css";

export function AstralExhibitCard() {
  return (
    <section className={styles.card} aria-label="3D 收藏馆">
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
        <span>夜神 RTX 5080</span>
      </CollectionLink>
      <div className={styles.copy}>
        <div>
          <h2>
            <CollectionLink href="/collections/models/">3D 收藏馆</CollectionLink>
          </h2>
          <p>初音的 Fufu 和角色手办，也和 RO姬 × 初音未来联名硬件一起入柜。</p>
        </div>
      </div>
    </section>
  );
}
