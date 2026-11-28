import { siteConfig } from "@/content/site";
import { sitePath } from "@/lib/site-path";
import { MotionToggle } from "./site-motion";
import { CompanionToggle } from "./character-companion";
import { RoamingNotebook } from "./roaming-notebook";

/** A shared footer keeps every route connected to the same site map. */
export function SiteFooter() {
  return (
    <footer className="site-footer section-shell">
      <div className="footer-brand">
        <span className="brand-mark" aria-hidden="true">
          00
        </span>
        <div>
          <strong>{siteConfig.name}</strong>
          <span>{`${siteConfig.owner}'s Personal Site`}</span>
        </div>
      </div>
      <nav className="footer-navigation" aria-label="页脚导航">
        {siteConfig.navigation.map((item) => (
          <a href={sitePath(item.href)} key={item.href}>
            {item.label}
          </a>
        ))}
        <a href={sitePath("/collections/models/")}>3D 展厅</a>
        <a href={sitePath("/infra/")}>AI Infra Lab</a>
      </nav>
      <div className="footer-settings">
        <p>
          © {new Date().getFullYear()} {siteConfig.owner} · 持续更新中
        </p>
        <div className="footer-preferences">
          <CompanionToggle />
          <MotionToggle />
        </div>
      </div>
      <RoamingNotebook />
    </footer>
  );
}
