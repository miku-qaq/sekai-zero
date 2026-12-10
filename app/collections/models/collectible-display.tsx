import Image from "next/image";
import {
  collectibleAssetKey,
  collectibleExhibits,
  collectiblePath,
  collectibleRooms,
  type CollectibleExhibit,
} from "@/content/collectible-exhibits";
import { blenderSource, figurePortrait, modelAsset } from "@/lib/model-asset";
import { sitePath } from "@/lib/site-path";
import { SiteFooter } from "../../components/site-footer";
import { CollectionLink } from "../collection-link";
import { AstralViewer } from "../devices/astral-miku/astral-viewer";
import styles from "./collectibles.module.css";

export function CollectibleDisplay({ item }: { item: CollectibleExhibit }) {
  const room = collectibleRooms.find((r) => r.id === item.room)!;
  const siblings = collectibleExhibits.filter((e) => e.room === item.room);
  const next =
    siblings[(siblings.findIndex((e) => e.id === item.id) + 1) % siblings.length];
  const assetKey = collectibleAssetKey(item.id);
  const project = blenderSource(assetKey);
  const angles: [number, number, number] =
    item.id === "fufu-zodiac-2025-snake" ? [0.12, -0.5, 0] : [0.07, -0.2, 0];
  return (
    <main id="main-content" className={styles.display} data-room={item.room}>
      <article className="section-shell">
        <nav className={styles.crumb} aria-label="展品位置">
          <CollectionLink href="/collections/models/">3D 收藏馆</CollectionLink>
          <span aria-hidden="true">/</span>
          <CollectionLink href={"/collections/models/#" + room.id}>
            {room.name}
          </CollectionLink>
        </nav>
        <header className={styles.heading}>
          <h1>{item.name}</h1>
          <p>{item.maker}</p>
        </header>
        <AstralViewer
          key={assetKey}
          slug={assetKey}
          name={item.name}
          angles={angles}
          portrait={item.room === "figures" ? figurePortrait(item.id) : undefined}
        />
        <section className={styles.reference} aria-label="模型与原型">
          {item.reference && (
            <a
              href={item.source}
              className={styles.thumb}
              aria-label={item.name + "商品参考图与资料"}
            >
              <Image
                src={sitePath(item.reference)}
                width={160}
                height={160}
                alt=""
                unoptimized
                loading="lazy"
              />
            </a>
          )}
          <div>
            <h2>原型参考</h2>
            <p>{item.product}</p>
            <a href={item.source}>商品资料</a>
          </div>
          <div className={styles.modelNote}>
            <p>按公开商品图绘制的风格化模型，比例和遮挡处为估绘。</p>
            <a href={modelAsset(assetKey)} download={item.id + ".glb"}>
              下载 GLB 模型
            </a>
            {project && (
              <>
                {" · "}
                <a href={project}>Blender 源文件</a>
              </>
            )}
          </div>
        </section>
        <nav className={styles.neighbors} aria-label="继续逛展">
          <CollectionLink href={"/collections/" + item.room + "/"}>
            回到{room.name}图鉴
          </CollectionLink>
          <CollectionLink href={collectiblePath(next.id)}>
            <small>下一件</small>
            {next.name}
          </CollectionLink>
        </nav>
      </article>
      <SiteFooter />
    </main>
  );
}
