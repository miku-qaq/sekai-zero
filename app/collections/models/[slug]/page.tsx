import { CollectibleDisplay } from "../collectible-display";
import {
  collectibleAssetKey,
  collectibleExhibits,
  collectiblePath,
} from "@/content/collectible-exhibits";
import { FanDetail } from "../../devices/astral-miku/fan-detail";
import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import {
  exhibitPath,
  hardwareExhibits,
  posterPath,
  rooms,
} from "@/content/hardware-exhibits";
import { absoluteSiteUrl } from "@/lib/site-url";
import { blenderSource, modelAsset } from "@/lib/model-asset";
import { sitePath } from "@/lib/site-path";
import { SiteFooter } from "../../../components/site-footer";
import { CollectionLink } from "../../collection-link";
import { AstralViewer } from "../../devices/astral-miku/astral-viewer";
import styles from "../../devices/astral-miku/exhibit.module.css";

type Props = { params: Promise<{ slug: string }> };
export const dynamic = "force-static";
const exhibits = hardwareExhibits.filter((e) => e.id !== "astral-miku");
export function generateStaticParams() {
  return [...exhibits, ...collectibleExhibits].map((e) => ({ slug: e.id }));
}
async function getExhibit({ params }: Props) {
  const { slug } = await params;
  const item =
    collectibleExhibits.find((e) => e.id === slug) ??
    exhibits.find((e) => e.id === slug);
  if (!item) notFound();
  return item;
}
export async function generateMetadata(props: Props): Promise<Metadata> {
  const item = await getExhibit(props);
  const collectible = "room" in item;
  const title = item.name + " · 3D 展柜";
  const description = collectible
    ? [item.name, item.maker, "Mirena 的三维收藏"].join(" · ")
    : item.detail;
  return {
    title,
    description,
    alternates: {
      canonical: absoluteSiteUrl(
        collectible ? collectiblePath(item.id) : exhibitPath(item.id),
      ),
    },
    openGraph: {
      title,
      description,
      images: [
        absoluteSiteUrl(
          posterPath(collectible ? collectibleAssetKey(item.id) : item.id),
        ),
      ],
    },
  };
}
export default async function ModelPage(props: Props) {
  const e = await getExhibit(props);
  if ("room" in e) return <CollectibleDisplay item={e} />;
  const project = blenderSource(e.id);
  const triggerDetail =
    e.group === "controllers" ? sitePath(`/models/${e.id}-trigger-detail.webp`) : null;
  const room = rooms.find((r) => r.id === e.group)!;
  const siblings = hardwareExhibits.filter((x) => x.group === e.group);
  const next =
    siblings[(siblings.findIndex((x) => e.id === x.id) + 1) % siblings.length];
  return (
    <main id="main-content" className={styles.exhibit}>
      <article className="section-shell">
        <nav className={styles.crumb} aria-label="展品位置">
          <CollectionLink href="/collections/">奇妙收藏馆</CollectionLink>
          <span>/</span>
          <CollectionLink href={"/collections/models/#" + room.id}>
            {room.name}
          </CollectionLink>
          <span>/</span>
          <span aria-current="page">{e.kind}</span>
        </nav>
        <header className={styles.heading}>
          <h1>
            {e.name} <span>{e.edition}</span>
          </h1>
        </header>
        <AstralViewer key={e.id} slug={e.id} name={e.name} angles={e.angles} />
        <section
          className={
            triggerDetail ? `${styles.label} ${styles.triggerDetail}` : styles.label
          }
        >
          {triggerDetail && (
            <a className={styles.coolingImage} href={triggerDetail}>
              <Image
                src={triggerDetail}
                width={2400}
                height={1350}
                unoptimized
                loading="lazy"
                alt={`${e.name}侧后方的固定肩键与可动扳机`}
              />
              <span>放大扳机细节</span>
            </a>
          )}
          <div className={styles.about}>
            <h2>近看这件展品</h2>
            <p>{e.detail}</p>
          </div>
          <dl className={styles.specs}>
            <div>
              <dt>所属展柜</dt>
              <dd>
                <CollectionLink href={"/collections/models/#" + room.id}>
                  {room.name}
                </CollectionLink>
              </dd>
            </div>
            <div>
              <dt>下一件</dt>
              <dd>
                <CollectionLink href={exhibitPath(next.id)}>
                  {next.name} →
                </CollectionLink>
              </dd>
            </div>
          </dl>
        </section>
        <FanDetail slug={e.id} />
        <footer className={styles.credit}>
          <p>
            收藏馆依据公开产品图制作的外观模型，局部结构与比例按图估算。产品设计、角色与图案版权归各自权利人。
          </p>
          <p>
            <a href={modelAsset(e.id)} download={e.id + ".glb"}>
              下载 3D 模型（GLB）
            </a>{" "}
            ·{" "}
            {project && (
              <>
                <a href={project}>Blender 源文件</a>
                {" · "}
              </>
            )}
            {e.artSource && (
              <>
                <a href={e.artSource}>联名图案原厂参考图</a>
                {" · "}
              </>
            )}
            <a href={e.source}>
              {e.group === "rog" ? "ROG 中国产品资料" : "产品参考资料"}
            </a>
          </p>
        </footer>
      </article>
      <SiteFooter />
    </main>
  );
}
