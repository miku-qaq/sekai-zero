import Image from "next/image";
import { collectionItems } from "@/content/collection-items";
import { collectionExhibitions } from "@/content/exhibitions";
import { sitePath } from "@/lib/site-path";
import { CollectionLink } from "./collection-link";
import styles from "./collection-exhibitions.module.css";

export function CollectionExhibitions() {
  return (
    <section
      className={`section-shell section-pad ${styles.section}`}
      aria-labelledby="exhibitions-title"
    >
      <div className={`section-heading horizontal-heading ${styles.heading}`}>
        <div>
          <h2 id="exhibitions-title">主题小展</h2>
        </div>
        <CollectionLink className={styles.galleryLink} href="/collections/gallery/">
          打开画册
        </CollectionLink>
      </div>
      <div className={styles.grid}>
        {collectionExhibitions.map((exhibition) => {
          const preview = exhibition.items
            .slice(0, 3)
            .flatMap((id) => collectionItems.filter((item) => item.id === id));
          return (
            <CollectionLink
              key={exhibition.id}
              href={`/collections/gallery/?exhibit=${exhibition.id}`}
              className={styles.exhibition}
              data-tone={exhibition.tone}
            >
              <div className={styles.pictures} aria-hidden="true">
                {preview.map((item) => (
                  <span key={item.id} data-fit={item.fit}>
                    <Image
                      src={sitePath(item.image)}
                      alt=""
                      width={300}
                      height={420}
                      sizes="(max-width: 760px) 30vw, 12vw"
                      loading="lazy"
                      unoptimized
                    />
                  </span>
                ))}
              </div>
              <div className={styles.copy}>
                <h3>
                  {exhibition.title}
                  <small>{exhibition.items.length} 件</small>
                </h3>
                <p>{exhibition.description}</p>
              </div>
            </CollectionLink>
          );
        })}
      </div>
    </section>
  );
}
