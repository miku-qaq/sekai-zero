import type { Metadata } from "next";
import { currentFocus, profileQuestions } from "@/content/about";
import { profileFacts, publicProfile } from "@/content/profile";
import { characterBanner } from "@/content/site";
import { sitePath } from "@/lib/site-path";
import { AboutCharacters } from "../components/about-characters";
import { JourneyNavigation } from "../components/journey-navigation";
import { PageMasthead } from "../components/page-masthead";
import { SiteFooter } from "../components/site-footer";

import styles from "./about.module.css";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "关于我",
  description: `认识 ${publicProfile.handle}：南京大学 CS 在读，喜欢动漫与游戏，也在长期建设 SEKAI / 00。`,
};

export default function AboutPage() {
  return (
    <main id="main-content" className="subpage-main">
      <PageMasthead
        currentHref="/about/"
        artwork={characterBanner}
        title={`你好，我是 ${publicProfile.handle}。`}
        lead="南京大学 CS 在读，喜欢动漫和游戏，也喜欢把所学与热爱记下来。"
      />

      <section
        className="profile-overview section-shell section-pad"
        aria-labelledby="profile-title"
      >
        <div className="section-heading profile-heading">
          <h2 id="profile-title">我的小档案</h2>
        </div>
        <div className="profile-sheet">
          <dl className="profile-facts">
            {profileFacts.map((fact) => (
              <div id={fact.id} key={fact.label}>
                <dt>{fact.label}</dt>
                <dd>
                  {fact.href ? (
                    <a
                      className="profile-fact-link"
                      href={fact.href}
                      aria-label={fact.ariaLabel}
                    >
                      {fact.value}
                    </a>
                  ) : (
                    <strong>{fact.value}</strong>
                  )}
                  {fact.note ? <span>{fact.note}</span> : null}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section
        className={styles.characters}
        id="interests"
        aria-labelledby="influence-title"
      >
        <div className="section-shell">
          <div className="section-heading">
            <h2 id="influence-title">喜欢的角色。</h2>
          </div>
          <AboutCharacters />
        </div>
      </section>

      <section
        className="profile-dialogue section-shell section-pad"
        aria-labelledby="dialogue-title"
      >
        <div className="section-heading">
          <h2 id="dialogue-title">再聊几句。</h2>
        </div>
        <div className={styles.questions}>
          {profileQuestions.map((item, index) => (
            <details key={item.question} open={index === 0}>
              <summary>
                <strong>{item.question}</strong>
                <i aria-hidden="true">＋</i>
              </summary>
              <p>{item.answer}</p>
            </details>
          ))}
        </div>
      </section>

      <section className={`${styles.notes} section-pad`} aria-labelledby="focus-title">
        <div className="section-shell timeline-layout">
          <div className="section-heading">
            <h2 id="focus-title">学习与收藏。</h2>
          </div>
          <ul>
            {currentFocus.map((item) => (
              <li key={item.code}>
                <a href={sitePath(item.href)}>
                  <h3>{item.title}</h3>
                  <p>{item.copy}</p>
                </a>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <JourneyNavigation currentHref="/about/" />
      <SiteFooter />
    </main>
  );
}
