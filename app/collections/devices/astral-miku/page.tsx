import { FanDetail } from "./fan-detail";
import type { Metadata } from "next";
import { astralExhibit as exhibit } from "@/content/astral-miku";
import { modelAsset } from "@/lib/model-asset";
import { absoluteSiteUrl } from "@/lib/site-url";
import { SiteFooter } from "../../../components/site-footer";
import { CollectionLink } from "../../collection-link";
import { AstralViewer } from "./astral-viewer";
import styles from "./exhibit.module.css";

export const dynamic = "force-static";
const title = exhibit.name + " " + exhibit.edition + " · 3D 展柜";
const description =
  "旋转与放大 ROG 夜神 RTX 5080 国行联名显卡，近看金属背板上的 RO姬与初音未来、正面三枚风扇和第四枚背扇。";
export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: absoluteSiteUrl(exhibit.path) },
  openGraph: { title, description, images: [absoluteSiteUrl(exhibit.poster)] },
  twitter: { title, description, images: [absoluteSiteUrl(exhibit.poster)] },
};

export default function AstralExhibitPage() {
  return (
    <main id="main-content" className={styles.exhibit}>
      <article className="section-shell">
        <nav className={styles.crumb} aria-label="展品位置">
          <CollectionLink href="/collections/">奇妙收藏馆</CollectionLink>
          <span aria-hidden="true">/</span>
          <CollectionLink href="/collections/models/#rog">
            RO姬 × 初音未来
          </CollectionLink>
          <span aria-hidden="true">/</span>
          <span aria-current="page">3D 展柜</span>
        </nav>
        <header className={styles.heading}>
          <h1>
            {exhibit.name} <span>{exhibit.edition}</span>
          </h1>
        </header>
        <AstralViewer />
        <section className={styles.label} aria-labelledby="astral-details">
          <div className={styles.about}>
            <h2 id="astral-details">展品档案</h2>
            <p>
              这块国行背板的左边是红黑配色的 RO姬，右边是青发初音。黑色 X
              形压架把两人隔开，第四枚风扇露在卡尾。点「查看风扇」能看到正面三枚轴流风扇。用慢动作观察中间这枚和两侧相反的旋向，或暂停看叶尖和束流环的连接。
            </p>
          </div>
          <dl className={styles.specs}>
            <div>
              <dt>官方尺寸</dt>
              <dd>357.6 × 149.3 × 76 mm</dd>
            </div>
            <div>
              <dt>显存</dt>
              <dd>16 GB GDDR7</dd>
            </div>
            <div>
              <dt>显示输出</dt>
              <dd>
                3 × DisplayPort 2.1b
                <br />2 × HDMI 2.1b
              </dd>
            </div>
          </dl>
        </section>
        <FanDetail slug="astral-miku" />
        <footer className={styles.credit}>
          <p>
            收藏馆依据 ROG 中国大陆产品图重建双人背板，结构细节按图估算。联名原画由
            Hanasa 绘制，产品与角色版权归 ASUS ROG 与 Crypton Future Media
            等相应权利人。
          </p>
          <p>
            <a href={modelAsset("astral-miku")} download="astral-miku.glb">
              下载 3D 模型（GLB）
            </a>
            <span aria-hidden="true"> · </span>
            <a href={exhibit.backplate}>国行双人背板参考图</a>
            <span aria-hidden="true"> · </span>
            <a href={exhibit.specs}>产品规格</a>
            <span aria-hidden="true"> · </span>
            <CollectionLink href="/collections/models/miku-x870e/">
              下一件 · ROG Strix X870E-H →
            </CollectionLink>
          </p>
        </footer>
      </article>
      <SiteFooter />
    </main>
  );
}
