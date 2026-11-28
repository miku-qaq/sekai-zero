import Image from "next/image";
import { astralExhibit as exhibit } from "@/content/astral-miku";
import { sitePath } from "@/lib/site-path";
import { CollectionLink } from "./collection-link";
import styles from "./astral-exhibit.module.css";

export function AstralExhibitCard() {
  return (
    <div className={styles.card}>
      <div className={styles.copy}>
        <p className={styles.kind}>硬件 3D 收藏馆</p>
        <h2>
          RO姬 × 初音未来 <span>八件联名硬件与十二件日常收藏</span>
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
        <Image
          src={sitePath(exhibit.poster)}
          alt=""
          width={1280}
          height={720}
          sizes="(max-width: 650px) 94vw, 54vw"
          loading="lazy"
          unoptimized
        />
      </CollectionLink>
    </div>
  );
}
