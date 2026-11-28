import { publicProfile } from "@/content/profile";
import type { Metadata } from "next";
import Image from "next/image";
import { collectionItems } from "@/content/collection-items";
import {
  collectionRecordCount,
  collectionRooms,
  type CollectionRoomId,
} from "@/content/collections";
import { sitePath } from "@/lib/site-path";
import { absoluteSiteUrl } from "@/lib/site-url";
import { JourneyNavigation } from "../components/journey-navigation";
import { SiteFooter } from "../components/site-footer";
import { CollectionLink } from "./collection-link";
import { CollectionExhibitions } from "./collection-exhibitions";
import { AstralExhibitCard } from "./astral-exhibit-card";
import { CollectionDiscovery } from "./collection-discovery";
import { RoomShelf } from "./room-shelf";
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

const itemsById = new Map(collectionItems.map((item) => [item.id, item]));
const jacketIds = ["wandering-witch", "steam-1761390", "bocchi-the-rock"];
const roomCovers: Record<CollectionRoomId, string> = {
  anime: "frieren",
  games: "steam-1687950",
  figures: "figure-002",
  fufu: "fufu-zodiac-2023-rabbit",
  controllers: "controller-apex4-yae-miko",
  devices: "device-iphone-17-pro",
  headphones: "headphone-sony-wh-1000xm5",
};

export default function CollectionsPage() {
  return (
    <main id="main-content" className={`subpage-main ${styles.collectionPage}`}>
      <header className={`section-shell ${styles.opening}`} id="top">
        <nav aria-label="当前位置" className={styles.breadcrumb}>
          <CollectionLink href="/">首页</CollectionLink>
          <span aria-hidden="true">/</span>
          <span aria-current="page">奇妙收藏馆</span>
        </nav>
        <div className={styles.bookCover}>
          <div className={styles.introduction}>
            <p className={styles.imprint} lang="en">
              {publicProfile.handle}’s Wonder Collection
            </p>
            <h1>
              奇妙收藏馆<span aria-hidden="true">.</span>
            </h1>
            <p className={styles.lead}>
              看过的动画、玩过的游戏，和陪在身边的小小收藏。
            </p>
            <p className={styles.totals}>
              {String(collectionRooms.length).padStart(2, "0") + " 间独立展柜"}
              <span aria-hidden="true"> / </span>
              {collectionRecordCount + " 条收藏记录"}
            </p>
            <div className={styles.coverActions}>
              <CollectionLink href="/collections/gallery/">
                翻开画册 <span aria-hidden="true">↗</span>
              </CollectionLink>
              <CollectionLink href="/collections/models/">
                三维展厅 <span aria-hidden="true">→</span>
              </CollectionLink>
            </div>
          </div>
          <div className={styles.jackets} aria-label="画册精选封面" role="group">
            {jacketIds.map((id) => {
              const item = itemsById.get(id);
              return (
                item && (
                  <CollectionLink
                    href={`/collections/gallery/?room=${item.room}&item=${item.id}`}
                    key={item.id}
                    className={styles.jacket}
                    aria-label={`在画册中查看${item.title}`}
                    title={item.title}
                  >
                    <Image
                      src={sitePath(item.image)}
                      alt=""
                      width={300}
                      height={450}
                      sizes="(max-width: 700px) 30vw, (max-width: 1100px) 16vw, 200px"
                      loading="eager"
                      unoptimized
                    />
                  </CollectionLink>
                )
              );
            })}
          </div>
        </div>
      </header>

      <div className={`section-shell ${styles.halls}`}>
        <RoomShelf>
          {collectionRooms.map((room) => {
            const item = itemsById.get(roomCovers[room.id]);
            return (
              <CollectionLink
                href={room.href}
                key={room.id}
                className={styles.room}
                data-room={room.id}
              >
                <span className={styles.roomPrint}>
                  {item && (
                    <Image
                      src={sitePath(item.image)}
                      alt={item.imageAlt}
                      width={260}
                      height={310}
                      sizes="(max-width: 700px) 37vw, 160px"
                      loading="eager"
                      unoptimized
                    />
                  )}
                </span>
                <strong>{room.label}</strong>
                <small>
                  {room.count} {room.unit}
                </small>
              </CollectionLink>
            );
          })}
        </RoomShelf>
        <AstralExhibitCard />
        <nav className={styles.moreWays} aria-label="收藏馆其他玩法">
          <a href="#exhibitions-title">
            主题小展 <span aria-hidden="true">↓</span>
          </a>
          <a href="#collection-discovery">
            随机逛一件 <span aria-hidden="true">↓</span>
          </a>
        </nav>
      </div>
      <CollectionExhibitions />
      <CollectionDiscovery />
      <JourneyNavigation currentHref="/collections/" />
      <SiteFooter />
    </main>
  );
}
