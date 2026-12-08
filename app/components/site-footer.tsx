import Image from "next/image";
import { siteConfig } from "@/content/site";
import { sitePath } from "@/lib/site-path";
import { CharacterMark } from "./character-mark";
import { MotionToggle } from "./site-motion";
import { CompanionToggle } from "./character-companion";
import { RoamingNotebook } from "./roaming-notebook";
import styles from "./site-footer.module.css";

/** A shared footer keeps every route connected to the same site map. */
export function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <div
        id="lakeside-station"
        className={styles.station}
        data-station
        data-ambient-motion
      >
        <picture>
          <source
            media="(max-width: 700px)"
            srcSet={sitePath("/artwork/lakeside-station-small.webp?v=07c902001ddf")}
          />
          <Image
            src={sitePath("/artwork/lakeside-station.webp?v=531305b9c9ae")}
            width={2172}
            height={724}
            alt="湖畔车站的晚霞里，初音面向背着吉他的波奇，笑着摊开手，伊蕾娜在一旁捧着书。"
            loading="lazy"
            unoptimized
          />
        </picture>
        <span className={styles.petals} aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      </div>
      <div className="site-footer section-shell">
        <div className="footer-brand">
          <CharacterMark />
          <div>
            <strong>{siteConfig.name}</strong>
            <small>
              © {new Date().getFullYear()} {siteConfig.owner}
            </small>
          </div>
        </div>
        <nav className="footer-navigation" aria-label="页脚导航">
          {siteConfig.navigation.map((item) => (
            <a href={sitePath(item.href)} key={item.href}>
              {item.label}
            </a>
          ))}
          <a href={sitePath("/collections/models/")}>3D 展厅</a>
          <a href={sitePath("/miku/")}>初音小舞台</a>
          <a href={sitePath("/infra/")}>AI Infra Lab</a>
        </nav>
        <div className="footer-settings">
          <div className="footer-preferences">
            <CompanionToggle />
            <MotionToggle />
          </div>
        </div>
        <RoamingNotebook />
      </div>
    </footer>
  );
}
