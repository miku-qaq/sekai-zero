import {
  collectibleExhibits,
  collectibleRooms,
  collectiblePath,
  collectibleAssetKey,
} from "@/content/collectible-exhibits";
import { publicProfile } from "@/content/profile";
import { cartridgePath, cartridges } from "@/content/cartridges";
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
const title = "Mirena 的 3D 收藏馆";
const description = `${publicProfile.handle} 的三维展厅，陈列 Fufu 毛绒、角色手办、${rogExhibitCount} 件 RO姬 × 初音未来联名硬件和日常设备。`;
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
export default function ModelMuseum() {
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
            <span>3D</span> 收藏馆
          </h1>
          <p>
            {collectibleRooms
              .map(
                (r) =>
                  collectibleExhibits.filter((e) => e.room === r.id).length +
                  (r.id === "fufu" ? " 只 Fufu" : " 件手办"),
              )
              .join("、")}
            ，还有我的 {hardwareExhibits.length} 件硬件。
          </p>
        </header>
        <nav className={styles.index} aria-label="展柜目录">
          <CollectionLink href={cartridgePath}>
            Switch 卡带<small>{cartridges.length}</small>
          </CollectionLink>
          {collectibleRooms.map((r) => (
            <a key={r.id} href={"#" + r.id}>
              {r.name}
              <small>{collectibleExhibits.filter((e) => e.room === r.id).length}</small>
            </a>
          ))}
          {rooms.map((r) => (
            <a key={r.id} href={"#" + r.id}>
              {r.name}{" "}
              <small>{hardwareExhibits.filter((e) => e.group === r.id).length}</small>
            </a>
          ))}
        </nav>
        {collectibleRooms.map((r) => (
          <section key={r.id} id={r.id} className={styles.room}>
            <header className={styles.roomTitle}>
              <h2>{r.name}</h2>
            </header>
            <div className={styles.toyGrid}>
              {collectibleExhibits
                .filter((e) => e.room === r.id)
                .map((item) => (
                  <CollectionLink
                    href={collectiblePath(item.id)}
                    key={item.id}
                    className={styles.toyTile}
                  >
                    <span className={styles.toyPhoto}>
                      <ModelImage
                        slug={collectibleAssetKey(item.id)}
                        alt=""
                        sizes="(max-width: 680px) 46vw, (max-width: 980px) 29vw, 255px"
                        loading="lazy"
                      />
                    </span>
                    <strong>{item.name}</strong>
                  </CollectionLink>
                ))}
            </div>
          </section>
        ))}
        {rooms.map((r) => {
          const entries = hardwareExhibits.filter((e) => e.group === r.id);
          return (
            <section key={r.id} id={r.id} className={styles.room}>
              <header className={styles.roomTitle}>
                <h2>{r.name}</h2>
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
                      {e.id === "astral-miku" && <p>双人背板，正反两面共四枚风扇。</p>}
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
