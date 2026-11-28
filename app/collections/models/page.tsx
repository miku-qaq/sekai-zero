import { publicProfile } from "@/content/profile";
import type { Metadata } from "next";
import {
  hardwareExhibits,
  exhibitPath,
  posterPath,
  rogExhibitCount,
  rooms,
} from "@/content/hardware-exhibits";
import { absoluteSiteUrl } from "@/lib/site-url";
import { SiteFooter } from "../../components/site-footer";
import { CollectionLink } from "../collection-link";
import { ModelImage } from "../model-image";
import styles from "./models.module.css";

export const dynamic = "force-static";
const title = "硬件 3D 收藏馆";
const description = `逐件旋转 RO姬 × 初音未来的 ${rogExhibitCount} 件联名硬件，以及 ${publicProfile.handle} 收藏的主机、移动设备、手柄和耳机。`;
export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: absoluteSiteUrl("/collections/models/") },
  openGraph: {
    title,
    description,
    images: [absoluteSiteUrl(posterPath("astral-miku"))],
  },
};
export default function HardwareMuseum() {
  return (
    <main id="main-content" className={styles.museum}>
      <div className="section-shell">
        <nav aria-label="展厅位置" className={styles.crumb}>
          <CollectionLink href="/collections/">奇妙收藏馆</CollectionLink>
          <span>/</span>
          <span aria-current="page">三维展厅</span>
        </nav>
        <header className={styles.intro}>
          <h1>
            硬件 <span>3D</span> 收藏馆
          </h1>
          <p>
            {hardwareExhibits.length} 件展品均可旋转、放大，也可打开高清整机图细看。
          </p>
        </header>
        <nav className={styles.index} aria-label="展柜目录">
          {rooms.map((r) => (
            <a key={r.id} href={"#" + r.id}>
              {r.name}{" "}
              <small>{hardwareExhibits.filter((e) => e.group === r.id).length}</small>
            </a>
          ))}
        </nav>
        {rooms.map((r) => {
          const entries = hardwareExhibits.filter((e) => e.group === r.id);
          return (
            <section key={r.id} id={r.id} className={styles.room}>
              <header className={styles.roomTitle}>
                <h2>{r.name}</h2>
                <span>
                  {entries.length} 件{r.id === "rog" ? "联名硬件" : "馆藏"}
                </span>
              </header>
              <div className={styles.grid}>
                {entries.map((e) => (
                  <CollectionLink
                    className={
                      e.id === "astral-miku"
                        ? `${styles.tile} ${styles.featured}`
                        : styles.tile
                    }
                    href={exhibitPath(e.id)}
                    key={e.id}
                  >
                    <div className={styles.photo}>
                      <ModelImage
                        slug={e.id}
                        alt={
                          e.id === "astral-miku" ? "RO姬与初音未来同框的夜神背板" : ""
                        }
                        sizes={
                          e.id === "astral-miku"
                            ? "(max-width: 680px) calc(100vw - 40px), (max-width: 1330px) 62vw, 800px"
                            : "(max-width: 980px) 46vw, (max-width: 1330px) 30vw, 388px"
                        }
                        loading={e.id === "astral-miku" ? "eager" : "lazy"}
                      />
                    </div>
                    <div className={styles.info}>
                      <span>{e.kind}</span>
                      <strong>{e.name}</strong>
                      {e.edition && <small>{e.edition}</small>}
                      {e.id === "astral-miku" ? (
                        <>
                          <p>
                            转过显卡看双人背板，或切到风扇视角，近看四枚独立转动的叶轮。
                          </p>
                          <b>
                            打开显卡展柜 <span aria-hidden="true">→</span>
                          </b>
                        </>
                      ) : (
                        <b aria-hidden="true">→</b>
                      )}
                    </div>
                  </CollectionLink>
                ))}
              </div>
            </section>
          );
        })}
      </div>
      <SiteFooter />
    </main>
  );
}
