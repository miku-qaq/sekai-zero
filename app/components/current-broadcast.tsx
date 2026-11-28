import { currentBroadcast } from "@/content/now";
import { currentRelease } from "@/content/releases";
import { sitePath } from "@/lib/site-path";
import styles from "./current-broadcast.module.css";

/** Confirmed personal notes stay separate from the site's latest release. */
export function CurrentBroadcast() {
  return (
    <section
      className={`${styles.broadcast} section-shell section-pad`}
      id="current"
      aria-labelledby="current-title"
    >
      <header className={styles.heading}>
        <h2 id="current-title">{currentBroadcast.headline}</h2>
        <p>
          记录于{" "}
          <time dateTime={currentBroadcast.updatedAt.replaceAll(".", "-")}>
            {currentBroadcast.updatedAt}
          </time>
        </p>
      </header>
      <div className={styles.signalGrid}>
        {currentBroadcast.signals.map((signal) => (
          <article className={styles.signal} key={signal.code}>
            <span className={styles.category}>{signal.status}</span>
            <h3>
              <a href={sitePath(signal.href)}>{signal.title}</a>
            </h3>
            <p>{signal.copy}</p>
          </article>
        ))}
      </div>
      <a
        className={styles.latestRelease}
        href={sitePath(`/logs/#ep-${currentRelease.number}`)}
      >
        <span className={styles.releaseLabel}>
          世界线更新 · {currentRelease.episode}
        </span>
        <strong>{currentRelease.title}</strong>
        <time dateTime={currentRelease.date.replaceAll(".", "-")}>
          {currentRelease.date}
        </time>
      </a>
    </section>
  );
}
