import { worldRoutes, type WorldRouteHref } from "@/content/site";
import { sitePath } from "@/lib/site-path";

export function JourneyNavigation({ currentHref }: { currentHref: WorldRouteHref }) {
  const currentIndex = worldRoutes.findIndex((route) => route.href === currentHref);

  if (currentIndex < 0) return null;

  const next = worldRoutes[currentIndex + 1];

  return (
    <nav className="journey-navigation section-shell" aria-label="继续浏览网站">
      <a className="journey-link journey-previous" href={sitePath("/")}>
        返回首页
      </a>
      {next && (
        <a className="journey-link journey-next" href={sitePath(next.href)}>
          <span className="sr-only">下一站：</span>
          {next.navLabel}
        </a>
      )}
    </nav>
  );
}
