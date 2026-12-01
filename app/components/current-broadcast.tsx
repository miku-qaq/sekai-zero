import Image from "next/image";
import { currentBroadcast } from "@/content/now";
import { currentRelease } from "@/content/releases";
import { sitePath } from "@/lib/site-path";
import styles from "./current-broadcast.module.css";

/** The date beside the heading belongs to Mirena's notes, not the site release. */
export function CurrentBroadcast() {
  return (
    <section
      className={`${styles.broadcast} section-shell section-pad`}
      id="current"
      aria-labelledby="current-title"
    >
      <header className={styles.heading}>
        <h2 id="current-title">{currentBroadcast.headline}</h2>
        <time dateTime={currentBroadcast.updatedAt.replaceAll(".", "-")}>
          {currentBroadcast.updatedAt}
        </time>
      </header>
      <div className={styles.frames} data-scene-reveal>
        {currentBroadcast.signals.map((signal) => (
          <a className={styles.frame} key={signal.code} href={sitePath(signal.href)}>
            <span className={styles.window}>
              <Image
                src={sitePath(signal.illustration)}
                alt=""
                width={512}
                height={1024}
                sizes="(max-width: 700px) 31vw, (max-width: 1400px) 24vw, 350px"
                unoptimized
              />
            </span>
            <h3>
              <span className={styles.fullTitle}>{signal.title}</span>
              <span className={styles.compactTitle}>{signal.compactTitle}</span>
            </h3>
            <p>{signal.copy}</p>
          </a>
        ))}
      </div>
      <a
        className={styles.latestRelease}
        href={sitePath(`/logs/#ep-${currentRelease.number}`)}
      >
        <span>{currentRelease.episode}</span>
        <strong>{currentRelease.title}</strong>
        <time dateTime={currentRelease.date.replaceAll(".", "-")}>
          {currentRelease.date}
        </time>
      </a>
    </section>
  );
}
