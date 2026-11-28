import type { Metadata } from "next";
import { chaptersForLesson } from "@/content/infra/books/library";
import { catalog, lessonPath } from "@/content/infra/catalog";
import { papers, type Paper } from "@/content/infra/papers";
import { research } from "@/content/infra/research";
import { sitePath } from "@/lib/site-path";
import { PaperProgress } from "../progress";
import { ResourcesFilter } from "../resources-filter";
import { ResourcesHeader } from "../resources-header";
import styles from "../resources.module.css";

export const dynamic = "force-static";
export const metadata: Metadata = {
  title: "论文与科研 · MIKU AI Infra Lab",
  description:
    "对照模型、训练与推理系统原始论文的机制、实验和适用边界，围绕可证伪的问题设计实验。",
};

const paperById = new Map(papers.map((paper) => [paper.id, paper]));
const chronological = [...papers].sort((a, b) => a.year - b.year);
const years = Array.from(new Set(chronological.map((paper) => paper.year)));

function PaperCard({ paper }: { paper: Paper }) {
  const reader = chaptersForLesson(paper.lesson)[0];
  const lesson = catalog.find((lesson) => lesson.id === paper.lesson);
  return (
    <article className={styles.paper} aria-labelledby={`title-${paper.id}`}>
      <div className={styles.paperHead}>
        <div>
          <p className={styles.metadata}>
            <time>{paper.year}</time>
            <span aria-hidden="true"> / </span>
            {paper.venue} · {paper.topic}
          </p>
          <h3 id={`title-${paper.id}`} lang="en">
            {paper.name}
          </h3>
        </div>
        <PaperProgress id={paper.id} />
      </div>
      <p className={styles.mechanism}>{paper.mechanism}</p>
      <dl className={styles.paperFacts}>
        <div>
          <dt>怎样读实验</dt>
          <dd>{paper.experiment}</dd>
        </div>
        <div>
          <dt>适用边界</dt>
          <dd>{paper.limit}</dd>
        </div>
      </dl>
      <div className={styles.actions}>
        <a className={styles.primaryLink} href={paper.url}>
          论文原文 <span aria-hidden="true">↗</span>
        </a>
        {["ddp", "flashattention"].includes(paper.id) && (
          <a
            className={styles.inlineLink}
            href={sitePath(
              "/infra/benchmarks/#" +
                (paper.id === "ddp" ? "ddp-backward" : "attention"),
            )}
          >
            复现论文机制 · 原始数据与复跑代码
          </a>
        )}
        {reader && (
          <a className={styles.inlineLink} href={sitePath(reader.path)}>
            教材推导 · {reader.chapter.title}
          </a>
        )}
        {paper.code && (
          <a className={styles.inlineLink} href={paper.code}>
            项目源码 <span aria-hidden="true">↗</span>
          </a>
        )}
        {lesson && (
          <a className={styles.inlineLink} href={sitePath(lessonPath(lesson.id))}>
            回看课程 · {lesson.title}
          </a>
        )}
      </div>
      {paper.related.length > 0 && (
        <div className={styles.related}>
          <strong>对照阅读</strong>
          <ul>
            {paper.related.map((id) => {
              const related = paperById.get(id);
              return (
                related && (
                  <li key={id}>
                    <a href={`#paper-${id}`}>
                      {related.name}
                      <span> · {related.topic}</span>
                    </a>
                  </li>
                )
              );
            })}
          </ul>
        </div>
      )}
    </article>
  );
}

export default function Research() {
  return (
    <main id="main-content" className={styles.page}>
      <ResourcesHeader
        title="论文与科研"
        description="从 GPipe 的流水线、FlashAttention 的访存读到推理服务里的缓存与采样。追踪原论文怎样组织计算、存储与通信，再设计能推翻机制解释的对照实验。"
        sections={[
          {
            id: "papers",
            name: "模型与系统论文索引",
            count: papers.length,
            unit: "篇",
          },
          { id: "questions", name: "研究问题", count: research.length, unit: "项" },
        ]}
      />
      <section id="papers" aria-labelledby="papers-heading" className={styles.section}>
        <div className={styles.sectionHeading}>
          <h2 id="papers-heading">模型与系统论文索引</h2>
          <p>
            按所列来源的发表年份排列。沿时间线定位论文，或按技术主题寻找可对照的工作。
          </p>
        </div>
        <nav className={styles.timeline} aria-label="论文发表时间线">
          {years.map((year) => (
            <div className={styles.timelineGroup} key={year}>
              <strong className={styles.year}>{year}</strong>
              <ul>
                {chronological
                  .filter((paper) => paper.year === year)
                  .map((paper) => (
                    <li key={paper.id}>
                      <a href={`#paper-${paper.id}`}>{paper.name}</a>
                    </li>
                  ))}
              </ul>
            </div>
          ))}
        </nav>
        <ResourcesFilter
          items={chronological.map((paper) => ({
            anchor: "paper-" + paper.id,
            topic: paper.topic,
            searchText: [
              paper.name,
              paper.year,
              paper.venue,
              paper.topic,
              paper.mechanism,
              paper.experiment,
              paper.limit,
            ].join(" "),
          }))}
          cards={chronological.map((paper) => (
            <PaperCard key={paper.id} paper={paper} />
          ))}
          searchLabel="查找论文"
          example="例如 ZeRO、Lina、All-to-All"
          topicLabel="技术主题"
          allTopics="全部主题"
          unit="篇论文"
        />
      </section>
      <section
        id="questions"
        aria-labelledby="questions-heading"
        className={styles.section}
      >
        <div className={styles.sectionHeading}>
          <h2 id="questions-heading">研究问题</h2>
          <p>
            每个问题都给出比较对象、实验方法和可能推翻假设的观察。证据状态随问题单独记录。
          </p>
        </div>
        <div className={styles.questionList}>
          {research.map((question) => {
            const origin = paperById.get(question.paper);
            return (
              <article className={styles.question} key={question.id} id={question.id}>
                <p className={styles.metadata}>{question.evidence}</p>
                <h3>{question.title}</h3>
                <p>{question.context}</p>
                <div className={styles.hypothesis}>
                  <strong>待验证假设</strong>
                  <p>{question.hypothesis}</p>
                </div>
                <dl className={styles.facts}>
                  <div>
                    <dt>对照基线</dt>
                    <dd>{question.baseline}</dd>
                  </div>
                  <div>
                    <dt>实验方法</dt>
                    <dd>{question.protocol}</dd>
                  </div>
                  <div>
                    <dt>反例与判据</dt>
                    <dd>{question.failure}</dd>
                  </div>
                </dl>
                {origin && (
                  <a className={styles.inlineLink} href={`#paper-${origin.id}`}>
                    关联论文 · {origin.name} <span aria-hidden="true">↑</span>
                  </a>
                )}
              </article>
            );
          })}
        </div>
      </section>
    </main>
  );
}
