import Image from "next/image";
import { animeCatalog } from "@/content/anime";
import { worldRoutes } from "@/content/site";
import { sitePath } from "@/lib/site-path";
import { RouteStamp } from "./roaming-notebook";
import styles from "./world-map.module.css";

const collectionPreview = ["wandering-witch", "frieren", "bocchi-the-rock"]
  .map((id) => animeCatalog.find((entry) => entry.id === id))
  .filter((entry) => entry !== undefined);

export function WorldMap() {
  return (
    <section
      className={`section-shell section-pad ${styles.directory}`}
      aria-labelledby="world-map-title"
    >
      <div className={styles.lead}>
        <h2 id="world-map-title">从这里开始浏览。</h2>
        <a href={sitePath("/collections/anime/")} className={styles.feature}>
          <span className={styles.coverStack} aria-hidden="true">
            {collectionPreview.map((entry) => (
              <Image
                key={entry.id}
                src={sitePath(entry.image)}
                alt=""
                width={180}
                height={270}
                loading="lazy"
                unoptimized
              />
            ))}
          </span>
          <span>翻看动画收藏</span>
        </a>
      </div>
      <nav className={styles.routes} aria-label="站内目录">
        {worldRoutes.map((route) => (
          <a className={styles.route} href={sitePath(route.href)} key={route.href}>
            <h3>{route.title}</h3>
            <span className={styles.description}>{route.description}</span>
            <RouteStamp href={route.href} />
          </a>
        ))}
      </nav>
    </section>
  );
}
