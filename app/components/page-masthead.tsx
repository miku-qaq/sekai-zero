import Image from "next/image";
import { worldRoutes, type WorldRouteHref } from "@/content/site";
import { sitePath } from "@/lib/site-path";
import { CharacterPostcard } from "./character-postcard";
import styles from "./page-masthead.module.css";

type PageMastheadProps = {
  currentHref: WorldRouteHref;
  subpageLabel?: string;
  title: string;
  lead: string;
  meta?: readonly { label: string; value: string }[];
  artwork?: { src: string; alt: string; width: number; height: number };
  animate?: boolean;
};

export function PageMasthead({
  currentHref,
  subpageLabel,
  title,
  lead,
  meta = [],
  artwork,
  animate = true,
}: PageMastheadProps) {
  const route = worldRoutes.find((item) => item.href === currentHref);
  if (!route) throw new Error(`Unknown public route: ${currentHref}`);

  const showPostcard = !artwork && animate && currentHref !== "/collections/";
  const featuredCharacter =
    currentHref === "/links/" ? "elaina" : currentHref === "/logs/" ? "bocchi" : "miku";

  return (
    <section
      className={`section-shell ${styles.opening}`}
      id="top"
      data-artwork={artwork ? true : undefined}
      data-scene={showPostcard ? featuredCharacter : undefined}
      data-character-visual={showPostcard || undefined}
    >
      <nav className={styles.crumb} aria-label="当前位置">
        <a href={sitePath("/")}>首页</a>
        <span aria-hidden="true">/</span>
        {subpageLabel ? (
          <>
            <a href={sitePath(route.href)}>{route.navLabel}</a>
            <span aria-hidden="true">/</span>
            <span aria-current="page">{subpageLabel}</span>
          </>
        ) : (
          <span aria-current="page">{route.navLabel}</span>
        )}
      </nav>
      <div className={styles.copy}>
        <h1>{title}</h1>
        <p>{lead}</p>
        {meta.length > 0 && (
          <dl className={styles.meta}>
            {meta.map((item) => (
              <div key={item.label}>
                <dt>{item.label}</dt>
                <dd>{item.value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
      {artwork ? (
        <figure className={styles.illustration}>
          <Image
            src={sitePath(artwork.src)}
            alt={artwork.alt}
            width={artwork.width}
            height={artwork.height}
            sizes="(max-width: 760px) 100vw, 50vw"
            priority
          />
        </figure>
      ) : showPostcard ? (
        <CharacterPostcard
          key={featuredCharacter}
          featuredCharacter={featuredCharacter}
        />
      ) : null}
    </section>
  );
}
