import { publicProfile } from "@/content/profile";
import { sitePath } from "@/lib/site-path";
import type { Metadata } from "next";
import { studyPrinciples } from "@/content/study";
import { JourneyNavigation } from "../components/journey-navigation";
import { CharacterPostcard } from "../components/character-postcard";
import { SiteFooter } from "../components/site-footer";
import { StudyNotebook } from "../components/study-notebook";
import styles from "./study.module.css";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "计算机学习笔记",
  description: `${publicProfile.handle} 的学习笔记：整理大模型分布式训练系统，从 Transformer、多维并行、MoE 与 Parallel Folding，到自动并行策略和 GPU/NPU 性能实验。保留 CS224N 与 CS231n 笔记。`,
  openGraph: {
    title: "计算机学习舱 · SEKAI / 00",
    description:
      "大模型分布式训练系统：八个学习主题、十二个研究问题，连接 Transformer、并行训练、MoE 与工程实验。",
    images: [{ url: "og-study.png", alt: "SEKAI / 00 计算机学习舱分享卡片" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "计算机学习舱 · SEKAI / 00",
    description:
      "大模型分布式训练系统：八个学习主题、十二个研究问题，连接 Transformer、并行训练、MoE 与工程实验。",
    images: ["og-study.png"],
  },
};

export default function StudyPage() {
  return (
    <main id="main-content" className={`subpage-main ${styles.studyPage}`}>
      <header id="top" className={`section-shell ${styles.openNotebook}`}>
        <nav aria-label="当前位置" className={styles.crumb}>
          <a href={sitePath("/")}>首页</a>
          <span aria-hidden="true">/</span>
          <span aria-current="page">学习笔记</span>
        </nav>
        <div className={styles.notebookPages}>
          <div className={styles.notebookCopy}>
            <h1>把所学，记成自己的理解。</h1>
            <p>
              最近在学大模型分布式训练系统。从计算原理到并行策略，再到源码与性能实验。
            </p>
            <nav className={styles.studyEntrances} aria-label="选择学习入口">
              <a href="#note-search">查找学习笔记</a>
              <a href={sitePath("/infra/")}>进入 MIKU AI Infra Lab</a>
            </nav>
          </div>
          <div className={styles.bookmarks}>
            <CharacterPostcard featuredCharacter="miku" variant="bookmarks" />
          </div>
        </div>
      </header>

      <section className={styles.archive} aria-labelledby="archive-title">
        <div className="section-shell section-pad">
          <h2 className={styles.sectionTitle} id="archive-title">
            学习笔记
          </h2>
          <StudyNotebook />
        </div>
      </section>

      <section
        className={`${styles.protocol} section-shell section-pad`}
        aria-labelledby="protocol-title"
      >
        <h2 className={styles.sectionTitle} id="protocol-title">
          我的笔记方法
        </h2>
        <div className={styles.principleGrid}>
          {studyPrinciples.map((principle) => (
            <article key={principle.index}>
              <h3>{principle.title}</h3>
              <p>{principle.copy}</p>
            </article>
          ))}
        </div>
      </section>

      <JourneyNavigation currentHref="/study/" />
      <SiteFooter />
    </main>
  );
}
