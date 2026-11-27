import type { Metadata } from "next";
import { lessons, lessonPath } from "@/content/infra/catalog";
import { modules } from "@/content/infra/modules";
import { activities } from "@/content/infra/interactives";
import { ResourcesFilter } from "../resources-filter";
import { sitePath } from "@/lib/site-path";
import { ResourcesHeader } from "../resources-header";
import styles from "../resources.module.css";

export const dynamic = "force-static";
export const metadata: Metadata = {
  title: "实验室 · MIKU AI Infra Lab",
  description:
    "从指针、Warp 到集合通信和 MoE，逐步操作浏览器模型，或运行带有正确性检查的本地实验。",
};

export default function Labs() {
  const local = lessons.flatMap((lesson) =>
    lesson.lab ? [{ lesson, lab: lesson.lab }] : [],
  );
  const moduleName = new Map(modules.map((module) => [module.id, module.name]));
  return (
    <main id="main-content" className={styles.page}>
      <ResourcesHeader
        title="实验室"
        description="从一个可以手算的输入开始。在浏览器里单步追踪状态，再带着预测运行本地代码，核对输出和测量口径。"
        sections={[
          {
            id: "simulations",
            name: "浏览器模拟",
            count: activities.length,
            unit: "项",
          },
          { id: "experiments", name: "本地实验", count: local.length, unit: "项" },
        ]}
      />
      <section
        id="simulations"
        aria-labelledby="simulations-heading"
        className={styles.section}
      >
        <div className={styles.sectionHeading}>
          <h2 id="simulations-heading">浏览器模拟</h2>
          <p>
            调整参数、预测下一步，再播放状态变化。模拟中的时间和流量由各章给出的模型计算。
          </p>
        </div>
        <ResourcesFilter
          items={activities.map((a) => ({
            anchor: "sim-" + a.id,
            topic: moduleName.get(a.module) ?? a.module,
            searchText: [a.title, a.prompt, a.id, a.courseTitle, ...a.controls].join(
              " ",
            ),
          }))}
          cards={activities.map((a) => (
            <article key={a.id} className={styles.simCard}>
              <p className={styles.metadata}>{moduleName.get(a.module)}</p>
              <h3>
                <a href={sitePath(a.path)}>{a.title}</a>
              </h3>
              <p>{a.prompt}</p>
              <div className={styles.parameters}>
                <span>可调参数</span>
                <ul>
                  {a.controls.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
              </div>
              <a className={styles.inlineLink} href={sitePath(a.coursePath)}>
                配套课程 · {a.courseTitle}
              </a>
            </article>
          ))}
          searchLabel="查找模拟器"
          example="例如 分块、流水线、Warp"
          topicLabel="课程模块"
          allTopics="全部模块"
          unit="个模拟器"
          compact
        />
      </section>
      <section
        id="experiments"
        aria-labelledby="experiments-heading"
        className={styles.section}
      >
        <div className={styles.sectionHeading}>
          <h2 id="experiments-heading">本地实验</h2>
          <p>每个实验列出运行环境、源码和检查方法。CUDA 文件的实机验证状态单独记录。</p>
        </div>
        <div className={styles.fileList}>
          {local.map(({ lesson, lab }) => (
            <article key={lesson.id} className={styles.fileRow}>
              <div className={styles.fileName}>
                <span>{moduleName.get(lesson.module)}</span>
                <code>{lab.file}</code>
              </div>
              <div className={styles.fileBody}>
                <h3>
                  <a href={sitePath(lessonPath(lesson.id) + "#lab")}>
                    {lesson.title} <span aria-hidden="true">↗</span>
                  </a>
                </h3>
                <p>{lab.check}</p>
                <details>
                  <summary>运行环境与验证状态</summary>
                  <dl className={styles.facts}>
                    <div>
                      <dt>环境</dt>
                      <dd>{lab.environment}</dd>
                    </div>
                    <div>
                      <dt>状态</dt>
                      <dd>{lab.status}</dd>
                    </div>
                  </dl>
                </details>
              </div>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
