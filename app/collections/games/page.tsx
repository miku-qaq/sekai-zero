import { publicProfile } from "@/content/profile";
import type { Metadata } from "next";
import { gameCatalog, gameCatalogMeta } from "@/content/games";
import { cartridgePath, cartridges, cartridgeCounts } from "@/content/cartridges";
import { GameCard } from "./switch/cartridge";
import { CollectionLink } from "../collection-link";
import { absoluteSiteUrl } from "@/lib/site-url";
import { JourneyNavigation } from "../../components/journey-navigation";
import { PageMasthead } from "../../components/page-masthead";
import { SiteFooter } from "../../components/site-footer";
import { CollectionCredit } from "../collection-credit";
import { CollectionNavigation } from "../collection-navigation";
import { GameCatalog } from "../game-catalog";
import styles from "../games.module.css";

export const dynamic = "force-static";

const description = `${publicProfile.handle} 的游戏展柜，收藏 ${cartridges.length} 枚 Nintendo Switch 实体卡带与 ${gameCatalog.length} 款 Steam 游戏的游玩记录。`;

export const metadata: Metadata = {
  title: "游戏收藏 · 奇妙收藏馆",
  description,
  alternates: { canonical: absoluteSiteUrl("collections/games/") },
  openGraph: { title: "游戏收藏 · 奇妙收藏馆", description },
  twitter: { title: "游戏收藏 · 奇妙收藏馆", description },
};

const coverCount = gameCatalog.filter((game) => game.image).length;

export default function CollectionsGamesPage() {
  return (
    <main id="main-content" className={`subpage-main ${styles.gamesPage}`}>
      <PageMasthead
        currentHref="/collections/"
        animate={false}
        subpageLabel="游戏展柜"
        title="玩过的世界，也值得收藏。"
        lead="我的 Steam 游玩记录，和一枚枚装进口袋的 Switch 卡带。"
        meta={[
          {
            label: "Steam 记录",
            value: `${String(gameCatalog.length).padStart(3, "0")} 款`,
          },
          { label: "作品封面", value: `${String(coverCount).padStart(3, "0")} 张` },
          { label: "Switch 卡带", value: cartridges.length + " 枚" },
        ]}
      />

      <section
        className="section-shell section-pad"
        aria-labelledby="game-archive-title"
      >
        <CollectionLink href={cartridgePath} className={styles.vault}>
          <div>
            <strong>Switch 卡带展示柜</strong>
            <small>
              一代 {cartridgeCounts[1]} 枚 · 二代 {cartridgeCounts[2]} 枚
            </small>
          </div>
          <span className={styles.fan} aria-hidden="true">
            {[1, 9, 2].map((i) => (
              <span key={cartridges[i].id}>
                <GameCard card={cartridges[i]} />
              </span>
            ))}
          </span>
        </CollectionLink>
        <CollectionNavigation
          current="games"
          title="Steam 游戏库"
          titleId="game-archive-title"
        />

        <GameCatalog />

        <CollectionCredit label="游戏资料与封面来源" source="Steam">
          <p>{gameCatalogMeta.updatedAt} · 玩过 / 不排名</p>
          <p>{gameCatalogMeta.rightsNote}</p>
          <a href={gameCatalogMeta.sourceUrl} target="_blank" rel="noreferrer">
            打开 Steam 商店<span className="sr-only">（将在新标签页打开）</span>
          </a>
        </CollectionCredit>
      </section>

      <JourneyNavigation currentHref="/collections/" />
      <SiteFooter />
    </main>
  );
}
