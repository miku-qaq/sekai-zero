import { publicProfile } from "@/content/profile";
import type { Metadata } from "next";
import Image from "next/image";
import { animeCatalog } from "@/content/anime";
import { collectionRecordCount, collectionRooms } from "@/content/collections";
import { controllerCollection } from "@/content/controllers";
import { deviceCollection } from "@/content/devices";
import { figureCollection } from "@/content/figures";
import { fufuCollection } from "@/content/fufu";
import { gameCatalog } from "@/content/games";
import { headphoneCollection } from "@/content/headphones";
import { sitePath } from "@/lib/site-path";
import { absoluteSiteUrl } from "@/lib/site-url";
import { JourneyNavigation } from "../components/journey-navigation";
import { SiteFooter } from "../components/site-footer";
import { CollectionLink } from "./collection-link";
import { CollectionExhibitions } from "./collection-exhibitions";
import { AstralExhibitCard } from "./astral-exhibit-card";
import { CollectionDiscovery } from "./collection-discovery";
import styles from "./collections.module.css";

export const dynamic = "force-static";

const description = `${publicProfile.handle} 的奇妙收藏馆，收录动画、游戏、手办、初音未来 Fufu、手柄、设备与耳机，也能逐件旋转硬件 3D 模型。`;

export const metadata: Metadata = {
  title: "奇妙收藏馆",
  description,
  alternates: { canonical: absoluteSiteUrl("collections/") },
  openGraph: { title: "奇妙收藏馆 · SEKAI / 00", description },
  twitter: { title: "奇妙收藏馆 · SEKAI / 00", description },
};

const animePreview = animeCatalog.slice(0, 4);
const controllerPreview = controllerCollection.filter(
  (entry) => entry.id !== "controller-switch-pro",
);
const gamePreview = gameCatalog.filter((entry) => entry.image).slice(0, 4);
const figurePreviewIds = [
  "figure-001",
  "figure-002",
  "figure-007",
  "figure-009",
] as const;
const figurePreview = figurePreviewIds.flatMap((id) =>
  figureCollection.filter((entry) => entry.id === id),
);
const figureMikuCount = figureCollection.filter(
  (entry) => entry.character === "初音未来",
).length;
const devicePreviewIds = ["device-iphone-17-pro", "device-nintendo-switch-2"];
const devicePreview = devicePreviewIds.flatMap((id) =>
  deviceCollection.filter((entry) => entry.id === id),
);
const fufuPreview = fufuCollection;
const zodiacFufu = fufuCollection.filter((entry) => entry.kind === "zodiac");
const firstZodiacFufu = zodiacFufu.at(0);
const latestZodiacFufu = zodiacFufu.at(-1);
const fufuTimeline =
  firstZodiacFufu && latestZodiacFufu
    ? `${firstZodiacFufu.zodiac} ${firstZodiacFufu.year} 到 ${latestZodiacFufu.zodiac} ${latestZodiacFufu.year}`
    : "持续更新中的生肖时间线";

export default function CollectionsPage() {
  return (
    <main id="main-content" className={`subpage-main ${styles.collectionPage}`}>
      <header className={`section-shell ${styles.opening}`} id="top">
        <nav aria-label="收藏馆位置" className={styles.breadcrumb}>
          <CollectionLink href="/">首页</CollectionLink>
          <span aria-hidden="true">/</span>
          <span aria-current="page">奇妙收藏馆</span>
        </nav>
        <div className={styles.openingGrid}>
          <div className={styles.introduction}>
            <h1>把喜欢的世界，收进同一座馆。</h1>
            <p>看过的动画、玩过的游戏，和陪在身边的小小收藏。</p>
            <p className={styles.totals}>
              {String(collectionRooms.length).padStart(2, "0") + " 间独立展柜"}
              <span aria-hidden="true"> / </span>
              {collectionRecordCount + " 条收藏记录"}
            </p>
            <nav className={styles.quickLinks} aria-label="收藏馆浏览方式">
              <a href="#collection-directory-title">展柜目录 ↓</a>
              <CollectionLink href="/collections/gallery/">画册模式</CollectionLink>
              <a href="#exhibitions-title">主题小展</a>
              <a href="#collection-discovery">随机逛一件</a>
            </nav>
          </div>
          <AstralExhibitCard inOpening />
        </div>
      </header>

      <section
        className={`${styles.index} section-shell section-pad`}
        aria-labelledby="collection-directory-title"
      >
        <div className="section-heading horizontal-heading">
          <div>
            <h2 id="collection-directory-title">今天，想逛哪一间？</h2>
          </div>
        </div>

        <div className={styles.exhibits}>
          {collectionRooms.map((room) => (
            <CollectionLink
              href={room.href}
              key={room.id}
              className={styles.exhibit}
              data-tone={room.tone}
              data-room={room.id}
              data-scene-reveal
            >
              <div className={styles.exhibitHeading}>
                <span>
                  {room.count} {room.unit}
                </span>
              </div>
              <div className={styles.exhibitArtwork} aria-hidden="true">
                {room.id === "anime" || room.id === "games" ? (
                  <div className={styles.coverShelf}>
                    {(room.id === "anime" ? animePreview : gamePreview).map((entry) => (
                      <Image
                        key={entry.id}
                        src={sitePath(entry.image ?? "")}
                        alt=""
                        width={280}
                        height={420}
                        sizes="(max-width: 600px) 22vw, (max-width: 900px) 20vw, 12vw"
                        loading="lazy"
                        unoptimized
                      />
                    ))}
                  </div>
                ) : room.id === "figures" ? (
                  <div className={styles.figureShelf}>
                    {figurePreview.slice(0, 3).map((entry) => (
                      <span key={entry.id}>
                        {entry.product?.image ? (
                          <Image
                            src={sitePath(entry.product.image)}
                            alt=""
                            width={200}
                            height={260}
                            sizes="(max-width: 600px) 22vw, 12vw"
                            loading="lazy"
                            unoptimized
                          />
                        ) : (
                          <strong>{entry.motif}</strong>
                        )}
                        <b>{entry.character}</b>
                      </span>
                    ))}
                  </div>
                ) : room.id === "fufu" ? (
                  <div className={styles.plushShelf}>
                    {fufuPreview.map((entry) => (
                      <span key={entry.id}>
                        <Image
                          src={sitePath(entry.image)}
                          alt=""
                          width={160}
                          height={160}
                          sizes="(max-width: 600px) 24vw, 120px"
                          loading="lazy"
                          unoptimized
                        />
                        <b>{entry.year ?? "BIG"}</b>
                      </span>
                    ))}
                  </div>
                ) : room.id === "headphones" ? (
                  <div className={styles.controllerShelf}>
                    {headphoneCollection.map((entry) => (
                      <span key={entry.id}>
                        {entry.image ? (
                          <Image
                            src={sitePath(entry.image)}
                            alt=""
                            width={200}
                            height={160}
                            sizes="(max-width: 600px) 22vw, 160px"
                            loading="lazy"
                            unoptimized
                          />
                        ) : null}
                        <b>{entry.shortName}</b>
                      </span>
                    ))}
                  </div>
                ) : room.id === "devices" ? (
                  <div className={styles.deviceShelf}>
                    {devicePreview.map((entry) => (
                      <span key={entry.id}>
                        {entry.image ? (
                          <Image
                            src={sitePath(entry.image)}
                            alt=""
                            width={400}
                            height={300}
                            sizes="(max-width: 600px) 40vw, 22vw"
                            loading="lazy"
                            unoptimized
                          />
                        ) : (
                          <strong>{entry.shortName}</strong>
                        )}
                        <b>{entry.shortName}</b>
                      </span>
                    ))}
                  </div>
                ) : (
                  <div className={styles.controllerShelf}>
                    {controllerPreview.map((entry) => (
                      <span key={entry.id}>
                        <Image
                          src={sitePath(entry.image)}
                          alt=""
                          width={200}
                          height={160}
                          sizes="(max-width: 600px) 22vw, 160px"
                          loading="lazy"
                          unoptimized
                        />
                        <b>{entry.shortName}</b>
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <div className={styles.exhibitCopy}>
                <h3>{room.label}</h3>
                <p>
                  {room.id === "anime"
                    ? `看过的故事，留在这一面封面墙。`
                    : room.id === "games"
                      ? `Steam 里的足迹，总有想重温的世界。`
                      : room.id === "figures"
                        ? `${figureMikuCount} 种初音未来，还有来自不同作品的伙伴。`
                        : room.id === "fufu"
                          ? `从${fufuTimeline}，还有一只大 Fufu。`
                          : room.id === "devices"
                            ? "Apple 与 Nintendo，日常与游戏的陪伴。"
                            : room.id === "headphones"
                              ? "Sony 与 Apple，喜欢的声音常在耳边。"
                              : `Xbox、两代 Switch Pro，还有八重神子联名款。`}
                </p>
                <span className={styles.exhibitAction} aria-hidden="true">
                  →
                </span>
              </div>
            </CollectionLink>
          ))}
        </div>
      </section>

      <CollectionExhibitions />
      <CollectionDiscovery />

      <JourneyNavigation currentHref="/collections/" />
      <SiteFooter />
    </main>
  );
}
