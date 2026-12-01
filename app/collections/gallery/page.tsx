import type { Metadata } from "next";
import { absoluteSiteUrl } from "@/lib/site-url";
import { JourneyNavigation } from "../../components/journey-navigation";
import { SiteFooter } from "../../components/site-footer";
import { CollectionLink } from "../collection-link";
import { GalleryCatalog } from "./gallery-catalog";
import styles from "./gallery.module.css";

export const dynamic = "force-static";

const description =
  "一本可以慢慢翻的收藏画册：动画、游戏、手办、Fufu、手柄、设备与耳机。";

export const metadata: Metadata = {
  title: "收藏画册 · 奇妙收藏馆",
  description,
  alternates: { canonical: absoluteSiteUrl("collections/gallery/") },
  openGraph: { title: "收藏画册 · 奇妙收藏馆", description },
  twitter: { title: "收藏画册 · 奇妙收藏馆", description },
};

export default function CollectionGalleryPage() {
  return (
    <main id="main-content" className="subpage-main">
      <header id="top" className={`section-shell ${styles.opening}`}>
        <nav aria-label="当前位置" className={styles.breadcrumb}>
          <CollectionLink href="/">首页</CollectionLink>
          <span aria-hidden="true">/</span>
          <CollectionLink href="/collections/">奇妙收藏馆</CollectionLink>
        </nav>
        <h1>收藏画册</h1>
      </header>
      <section className={`section-shell ${styles.archive}`} aria-label="收藏画册">
        <GalleryCatalog />
      </section>
      <JourneyNavigation currentHref="/collections/" />
      <SiteFooter />
    </main>
  );
}
