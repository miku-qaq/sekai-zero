import type { Metadata } from "next";
import { cartridges, cartridgePath, cartridgeCounts } from "@/content/cartridges";
import { absoluteSiteUrl } from "@/lib/site-url";
import { SiteFooter } from "@/app/components/site-footer";
import { CollectionLink } from "../../collection-link";
import { CollectionCredit } from "../../collection-credit";
import { Vault } from "./vault";
import styles from "./vault.module.css";

export const dynamic = "force-static";

const description = `Mirena 的 ${cartridges.length} 枚 Nintendo Switch 实体卡带，收录 ${cartridgeCounts[1]} 枚一代黑卡和 ${cartridgeCounts[2]} 枚二代红卡。`;
export const metadata: Metadata = {
  title: "Switch 卡带展示柜 · 奇妙收藏馆",
  description,
  alternates: { canonical: absoluteSiteUrl(cartridgePath) },
  openGraph: {
    title: "Mirena 的 Switch 卡带展示柜",
    description,
    images: [absoluteSiteUrl(cartridges[2].image)],
  },
};

export default function SwitchRoom() {
  return (
    <main id="main-content" className={styles.page}>
      <div className={`section-shell ${styles.shell}`} data-ambient-motion>
        <nav className={styles.crumb} aria-label="展柜位置">
          <CollectionLink href="/collections/">奇妙收藏馆</CollectionLink>
          <span>/</span>
          <CollectionLink href="/collections/games/">游戏展柜</CollectionLink>
        </nav>
        <header className={styles.heading}>
          <h1>
            <span>Switch</span> 卡带展示柜
          </h1>
          <p>
            <b>{cartridges.length}</b> 枚
          </p>
        </header>
        <Vault />
        <CollectionCredit label="Switch 卡带展示柜" source="Nintendo Switch · 实体卡带">
          <p>
            卡壳颜色和展示编号按收藏截图整理。部分黑卡封面带有 Switch 2 Edition
            标记。《太鼓达人》仅记录了可见的编号前缀。
          </p>
          <p>
            封面取自任天堂商店及游戏图标，作品、商标与图像归各自权利方所有。陈列灵感来自小黑盒与{" "}
            <a
              href="https://github.com/GuLu-Mi/NSVault"
              target="_blank"
              rel="noreferrer"
            >
              GuLu-Mi 的 NS Vault
            </a>
            。
          </p>
          <ol className={styles.directory}>
            {cartridges.map((card) => (
              <li key={card.id}>
                <a href={card.source} target="_blank" rel="noreferrer">
                  {card.title}
                </a>
                <code>{card.code}</code>
              </li>
            ))}
          </ol>
        </CollectionCredit>
      </div>
      <SiteFooter />
    </main>
  );
}
