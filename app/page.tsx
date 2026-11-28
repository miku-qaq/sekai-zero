import Image from "next/image";
import { Instrument_Serif } from "next/font/google";
import { hardwareExhibits } from "@/content/hardware-exhibits";
import { publicProfile } from "@/content/profile";
import { characterBanner, favoriteChannels } from "@/content/site";
import { sitePath } from "@/lib/site-path";
import { CurrentBroadcast } from "./components/current-broadcast";
import { DimensionalGacha } from "./components/dimensional-gacha";
import { ShareButton } from "./components/share-button";
import { FavoriteChannels } from "./components/favorite-channels";
import { SiteFooter } from "./components/site-footer";
import { WorldMap } from "./components/world-map";

import styles from "./home.module.css";

const signature = Instrument_Serif({
  weight: "400",
  style: "italic",
  subsets: ["latin"],
  display: "swap",
  fallback: ["Georgia", "serif"],
});

// The homepage has no request-time data. Declaring the contract explicitly
// keeps Vinext's conservative static analyzer from skipping Pages export.
export const dynamic = "force-static";

export default function Home() {
  return (
    <main id="main-content" className={styles.home}>
      <section id="top" className={styles.cover} aria-labelledby="hero-title">
        <div className={`section-shell ${styles.spread}`}>
          <div className={styles.intro}>
            <h1 id="hero-title" className={styles.title}>
              <span className={styles.greeting}>你好，我是</span>
              <span className={`${styles.name} ${signature.className}`}>
                {publicProfile.handle}
                <span>.</span>
              </span>
            </h1>
            <p className={styles.bio}>
              {publicProfile.academicStatus}，喜欢{publicProfile.interests.join("和")}。
              <br />
              在这里记下所学，也收藏喜欢。
            </p>
          </div>
          <figure className={styles.artbook}>
            <div className={styles.sheets}>
              <picture className={styles.groupSheet} data-sheet="group">
                <source
                  media="(min-width: 361px)"
                  srcSet={sitePath(characterBanner.src)}
                  width={characterBanner.width}
                  height={characterBanner.height}
                />
                <Image
                  src={sitePath("/hero-anime-v3.webp")}
                  alt={characterBanner.alt}
                  width={1024}
                  height={1536}
                  loading="eager"
                  fetchPriority="high"
                  unoptimized
                />
              </picture>
              {favoriteChannels.map((channel) => (
                <div
                  className={styles.characterSheet}
                  data-sheet={channel.id}
                  key={channel.id}
                >
                  <div className={styles.coverCaption}>
                    <strong>{channel.name}</strong>
                    <span lang="en">{channel.romanized}</span>
                    <p>{channel.note}</p>
                  </div>
                  <Image
                    src={sitePath(channel.image)}
                    alt={channel.imageAlt}
                    width={1024}
                    height={1536}
                    loading="lazy"
                    unoptimized
                  />
                </div>
              ))}
            </div>
            <figcaption>
              <fieldset className={styles.bookmarks}>
                <legend>切换封面插画</legend>
                <span className={styles.captionLabel} aria-hidden="true">
                  换张封面
                </span>
                <label>
                  <input type="radio" name="home-cover" value="group" defaultChecked />
                  <span>合照</span>
                </label>
                {favoriteChannels.map((channel) => (
                  <label key={channel.id}>
                    <input type="radio" name="home-cover" value={channel.id} />
                    <span>{channel.name}</span>
                  </label>
                ))}
              </fieldset>
            </figcaption>
          </figure>
          <div className={styles.destinations}>
            <nav className={styles.portals} aria-label="首页精选入口">
              <a href={sitePath("/collections/models/")}>
                <span className={styles.linkTitle}>3D 收藏馆</span>
                <span className={styles.linkDetail}>
                  近看 {hardwareExhibits.length} 件硬件展品
                </span>
              </a>
              <a href={sitePath("/infra/")}>
                <span className={styles.linkTitle}>AI Infra Lab</span>
                <span className={styles.linkDetail}>GPU 与分布式训练</span>
              </a>
            </nav>
            <div className={styles.personalLinks}>
              <a href={sitePath("/about/")}>{`认识 ${publicProfile.handle}`}</a>
              <a href={sitePath("/study/#distributed-training-transformer-tp")}>
                阅读笔记
              </a>
              <a href="#favorites">角色画册</a>
            </div>
          </div>
        </div>
      </section>

      <CurrentBroadcast />

      <WorldMap />

      <section
        className={`section-pad ${styles.favorites}`}
        id="favorites"
        aria-labelledby="favorites-title"
      >
        <div className={`section-shell ${styles.favoriteSpread}`}>
          <div className={styles.featureHeading}>
            <h2 id="favorites-title">我的三位二次元老婆</h2>
            <p>音乐、远行与摇滚，三种喜欢。</p>
          </div>
          <FavoriteChannels />
        </div>
      </section>

      <section
        className="section-shell section-pad"
        id="gacha"
        aria-labelledby="gacha-title"
      >
        <div className={styles.gachaHeading}>
          <h2 id="gacha-title">抽一张今天的次元签。</h2>
        </div>
        <DimensionalGacha />
      </section>

      <section
        className={`section-shell ${styles.closing}`}
        aria-labelledby="finale-title"
      >
        <div>
          <h2 id="finale-title">谢谢你逛到这里。</h2>
          <p>读一篇笔记，或来打个招呼。</p>
        </div>
        <div className={styles.closingActions}>
          <a
            className="button button-primary"
            href={sitePath("/study/#distributed-training-transformer-tp")}
          >
            阅读笔记
          </a>
          <a className="button button-ghost" href={sitePath("/about/#contact")}>
            联系我
          </a>
          <ShareButton />
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}
