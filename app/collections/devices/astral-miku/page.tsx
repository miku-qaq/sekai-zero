import type { Metadata } from "next";
import { astralExhibit as exhibit } from "@/content/astral-miku";
import { sitePath } from "@/lib/site-path";
import { absoluteSiteUrl } from "@/lib/site-url";
import { SiteFooter } from "../../../components/site-footer";
import { CollectionLink } from "../../collection-link";
import { AstralViewer } from "./astral-viewer";
import styles from "./exhibit.module.css";

export const dynamic = "force-static";
const title = exhibit.name + " " + exhibit.edition + " · 3D 展柜";
const description =
  "旋转与放大 ROG 夜神 RTX 5080 初音未来联名显卡，近看三枚正面风扇、第四枚背扇和金属背板上的角色印刷。";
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
          <CollectionLink href="/collections/devices/">设备收藏</CollectionLink>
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
              从两枚黑色风扇沿着青绿色金属外框看向卡尾，第三枚风扇换成了初音绿。翻到背面，同色的第四枚风扇与初音未来的双马尾立绘并排，侧边的一道粉色灯带把两面连起来。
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
        <footer className={styles.credit}>
          <p>
            收藏馆依据公开产品图制作的外观模型。外观与标识归相应权利人，卡面插画署名为
            Art by Hanasa © CFM。
          </p>
          <p>
            <a href={sitePath("/models/astral-miku.glb")} download="astral-miku.glb">
              下载 3D 模型（GLB）
            </a>
            <span aria-hidden="true"> · </span>
            <a href={exhibit.gallery}>ROG 官方图库</a>
            <span aria-hidden="true"> · </span>
            <a href={exhibit.specs}>产品规格</a>
          </p>
        </footer>
      </article>
      <SiteFooter />
    </main>
  );
}
