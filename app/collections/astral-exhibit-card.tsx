import Image from "next/image";
import { astralExhibit as exhibit } from "@/content/astral-miku";
import { sitePath } from "@/lib/site-path";
import { CollectionLink } from "./collection-link";
import styles from "./astral-exhibit.module.css";

export function AstralExhibitCard() {
  return (
    <CollectionLink href={exhibit.path} className={styles.card}>
      <div className={styles.copy}>
        <p className={styles.kind}>数字展品</p>
        <h2>
          {exhibit.name} <span>{exhibit.edition}</span>
        </h2>
        <span className={styles.enter}>打开 3D 展柜</span>
      </div>
      <div className={styles.picture}>
        <Image
          src={sitePath(exhibit.poster)}
          alt=""
          width={1280}
          height={720}
          sizes="(max-width: 650px) 94vw, 54vw"
          loading="lazy"
          unoptimized
        />
      </div>
    </CollectionLink>
  );
}
