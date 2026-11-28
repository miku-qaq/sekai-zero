import { readingMap } from "@/content/infra/reading-map";
import type { Metadata } from "next";
import { catalog, lessonPath } from "@/content/infra/catalog";
import { modules } from "@/content/infra/modules";
import { termAnchor, terms } from "@/content/infra/terms";
import { sitePath } from "@/lib/site-path";
import { ResourcesFilter } from "../resources-filter";
import { ResourcesHeader } from "../resources-header";
import styles from "../resources.module.css";
import { Explorer } from "./explorer";

export const dynamic = "force-static";
export const metadata: Metadata = {
  title: "知识图谱与术语 · MIKU AI Infra Lab",
  description: "沿着课程依赖选择下一节课，查找中英术语、定义、易混概念和对应章节。",
};

export default function Atlas() {
  const nodes = catalog.map(
    ({ id, title, english, summary, prerequisites, module }) => ({
      id,
      title,
      english,
      summary,
      prerequisites,
      href: sitePath(lessonPath(id)),
      moduleName: modules.find((entry) => entry.id === module)?.name ?? module,
    }),
  );
  const glossary = terms.map((term) => {
    const lesson = nodes.find((node) => node.id === term.lesson);
    return {
      term,
      lesson,
      anchor: termAnchor(term.id),
      topic: lesson?.moduleName ?? "其他",
      searchText: [
        term.en,
        term.zh,
        term.definition,
        term.confusion,
        lesson?.title,
      ].join(" "),
    };
  });
  return (
    <main id="main-content" className={styles.page}>
      <ResourcesHeader
        title="知识图谱"
        description="从你想读的课往前找先修知识，或沿着它的后续章节继续学。遇到陌生概念时，可以在术语表里对照中英文。"
        sections={[
          {
            id: "reading-map",
            name: "主题对照",
            count: readingMap.reduce((sum, g) => sum + g.entries.length, 0),
            unit: "个入口",
          },
          { id: "dependencies", name: "课程依赖", count: nodes.length, unit: "节课" },
          {
            id: "glossary",
            name: "中英术语表",
            count: glossary.length,
            unit: "个词条",
          },
        ]}
      />
      <section
        id="dependencies"
        aria-labelledby="dependencies-heading"
        className={styles.section}
      >
        <div className={styles.sectionHeading}>
          <h2 id="dependencies-heading">课程依赖</h2>
          <p>每条连线表示一项直接先修关系。点选相邻章节，可以继续追踪这条路径。</p>
        </div>
        <Explorer nodes={nodes} />
      </section>
      <section
        id="glossary"
        aria-labelledby="glossary-heading"
        className={styles.section}
      >
        <div className={styles.sectionHeading}>
          <h2 id="glossary-heading">中英术语表</h2>
        </div>
        <ResourcesFilter
          items={glossary.map(({ anchor, topic, searchText }) => ({
            anchor,
            topic,
            searchText,
          }))}
          cards={glossary.map(({ term, lesson, anchor }) => (
            <article key={anchor} className={styles.term}>
              <header>
                <h3 lang="en">{term.en}</h3>
                <p>{term.zh}</p>
              </header>
              <p>{term.definition}</p>
              <p className={styles.termNote}>
                <strong>辨析</strong> {term.confusion}
              </p>
              {lesson && (
                <a className={styles.inlineLink} href={lesson.href}>
                  {lesson.title} <span aria-hidden="true">↗</span>
                </a>
              )}
            </article>
          ))}
          searchLabel="查找术语"
          example="例如 Warp、算术强度"
          topicLabel="课程模块"
          allTopics="全部模块"
          unit="个词条"
          compact
        />
      </section>
      <section
        id="reading-map"
        className={styles.section}
        aria-labelledby="map-heading"
      >
        <div className={styles.sectionHeading}>
          <h2 id="map-heading">按熟悉的主题找课</h2>
          <p>
            如果你也在读
            AIInfraGuide，可以按它的目录找到本站对应的推导或实验。对照日期为 2026 年 11
            月 28 日，目录章与独立文章均列入。
          </p>
        </div>
        {readingMap.map(({ group, entries }) => (
          <details key={group} className={styles.mapGroup}>
            <summary>
              {group} <small> {entries.length} 个入口</small>
            </summary>
            <ul>
              {entries.map((row) => (
                <li key={row.source}>
                  <strong>{row.topic}</strong>
                  <div>
                    {row.courses.map((id) => (
                      <a key={id} href={sitePath(lessonPath(id))}>
                        {catalog.find((c) => c.id === id)?.title}
                      </a>
                    ))}
                    <a className={styles.mapSource} href={row.source}>
                      参考目录原页 ↗
                    </a>
                  </div>
                </li>
              ))}
            </ul>
          </details>
        ))}
      </section>
    </main>
  );
}
