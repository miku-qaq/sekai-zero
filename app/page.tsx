import Image from "next/image";
import { Instrument_Serif } from "next/font/google";
import { publicProfile } from "@/content/profile";
import { favoriteChannels, rooftopCover } from "@/content/site";
import { sitePath } from "@/lib/site-path";
import { CoverArtbook, CoverRadio } from "./components/cover-artbook";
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

function RooftopPrint({
  className,
  main = false,
}: {
  className?: string;
  main?: boolean;
}) {
  return (
    <picture className={className} data-sheet={main ? "group" : undefined}>
      <source
        srcSet={`${sitePath(rooftopCover.smallSrc)} 800w, ${sitePath(rooftopCover.src)} ${rooftopCover.width}w`}
        sizes="(min-width: 1450px) 840px, (min-width: 1000px) 59vw, (min-width: 721px) 93vw, (min-width: 620px) 580px, 96vw"
      />
      <Image
        src={sitePath(rooftopCover.src)}
        alt={main ? rooftopCover.alt : ""}
        width={rooftopCover.width}
        height={rooftopCover.height}
        loading={main ? "eager" : "lazy"}
        fetchPriority={main ? "high" : undefined}
        unoptimized
      />
    </picture>
  );
}

// The homepage has no request-time data. Declaring the contract explicitly
// keeps Vinext's conservative static analyzer from skipping Pages export.
export const dynamic = "force-static";

export default function Home() {
  return (
    <main id="main-content" className={styles.home}>
      <section id="top" className={styles.cover} aria-labelledby="hero-title">
        <div className={`section-shell ${styles.spread}`}>
          <CoverArtbook>
            <div className={styles.sheets} data-ambient-motion="">
              <RooftopPrint className={styles.groupSheet} main />
              <span className={styles.breeze} aria-hidden="true">
                <span className={styles.scoreLeaf}>
                  <RooftopPrint />
                </span>
              </span>
              {favoriteChannels.map((channel) => (
                <div
                  className={styles.characterSheet}
                  data-sheet={channel.id}
                  key={channel.id}
                >
                  <Image
                    className={styles.coverPortrait}
                    src={sitePath(channel.image)}
                    alt={channel.imageAlt}
                    width={1024}
                    height={1536}
                    loading="lazy"
                    unoptimized
                  />
                  <Image
                    className={styles.coverSticker}
                    src={sitePath(`/characters/companions/${channel.id}-v1.webp`)}
                    alt=""
                    width={512}
                    height={512}
                    loading="lazy"
                    unoptimized
                  />
                </div>
              ))}
            </div>
            <figcaption className={styles.caption}>
              <div className={styles.intro}>
                <h1 id="hero-title" className={styles.title}>
                  <span className={styles.greeting}>你好，我是</span>
                  <span className={`${styles.name} ${signature.className}`}>
                    {publicProfile.handle}
                    <span>.</span>
                    <i className={styles.flourish} aria-hidden="true" />
                  </span>
                </h1>
                <p className={styles.bio}>
                  {publicProfile.academicStatus}，喜欢
                  {publicProfile.interests.join("和")}。
                </p>
              </div>
              <fieldset className={styles.bookmarks}>
                <legend>切换封面插画</legend>
                <label htmlFor="home-cover-group">
                  <CoverRadio value="group" />
                  <span className={styles.bookmark}>
                    <span aria-hidden="true" className={styles.frame}>
                      <RooftopPrint />
                    </span>
                    合照
                  </span>
                </label>
                {favoriteChannels.map((channel) => (
                  <label key={channel.id} htmlFor={`home-cover-${channel.id}`}>
                    <CoverRadio value={channel.id} />
                    <span className={styles.bookmark} data-character={channel.id}>
                      <span aria-hidden="true" className={styles.frame}>
                        <Image
                          src={sitePath(`/artwork/stamps/${channel.id}.webp`)}
                          alt=""
                          width={144}
                          height={144}
                          loading="lazy"
                          unoptimized
                        />
                      </span>
                      {channel.name}
                    </span>
                  </label>
                ))}
              </fieldset>
              <div className={styles.destinations}>
                <nav className={styles.portals} aria-label="首页精选入口">
                  <a href={sitePath("/collections/models/")}>
                    <span className={styles.portalImage} aria-hidden="true">
                      <Image
                        src={sitePath("/models/astral-miku-poster.webp")}
                        alt=""
                        width={960}
                        height={540}
                        sizes="92px"
                      />
                    </span>
                    <span className={styles.linkTitle}>3D 收藏馆</span>
                  </a>
                  <a href={sitePath("/infra/")}>
                    <span className={styles.portalImage} aria-hidden="true">
                      <Image
                        src={sitePath("/characters/companions/miku-v1.webp")}
                        alt=""
                        width={512}
                        height={512}
                        sizes="74px"
                      />
                    </span>
                    <span className={styles.linkTitle}>AI Infra Lab</span>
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
            </figcaption>
          </CoverArtbook>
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
