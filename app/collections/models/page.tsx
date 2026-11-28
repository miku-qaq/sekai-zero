import Image from "next/image";
import type { Metadata } from "next";
import {
  hardwareExhibits,
  exhibitPath,
  posterPath,
  rooms,
} from "@/content/hardware-exhibits";
import { sitePath } from "@/lib/site-path";
import { absoluteSiteUrl } from "@/lib/site-url";
import { SiteFooter } from "../../components/site-footer";
import { CollectionLink } from "../collection-link";
import styles from "./models.module.css";

export const dynamic = "force-static";
const title = "硬件 3D 收藏馆";
const description =
  "逐件旋转 RO姬 × 初音未来八件联名硬件，以及 Mikureina 收藏的主机、移动设备、手柄和耳机。";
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
          <p>从双人联名背板到掌心里的摇杆，挑一件，转过来看看。</p>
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
              {r.id === "rog" && (
                <p className={styles.lead}>
                  在八件国行硬件上寻找两人的不同模样，从彩绘、剪影和像素头像，到会换画面的光栅。
                </p>
              )}
              <div className={styles.grid}>
                {entries.map((e) => (
                  <CollectionLink
                    className={styles.tile}
                    href={exhibitPath(e.id)}
                    key={e.id}
                  >
                    <div className={styles.photo}>
                      <Image
                        src={sitePath(posterPath(e.id))}
                        alt={
                          e.id === "astral-miku" ? "RO姬与初音未来同框的夜神背板" : ""
                        }
                        width={1280}
                        height={720}
                        sizes="(max-width: 570px) 92vw, (max-width: 980px) 45vw, 28vw"
                        loading={e.id === "astral-miku" ? "eager" : "lazy"}
                        unoptimized
                      />
                    </div>
                    <div className={styles.info}>
                      <span>{e.kind}</span>
                      <strong>{e.name}</strong>
                      <small>{e.edition}</small>
                      <b aria-hidden="true">↗</b>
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
