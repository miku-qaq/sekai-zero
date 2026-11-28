import { BookShelf, Layers } from "../books/library-ui";
import { books, chapters } from "@/content/infra/books/library";
import type { Metadata } from "next";
import { catalog, lessonPath } from "@/content/infra/catalog";
import { volumes, researchPath, textbookEntries } from "@/content/infra/textbook";
import { reviews } from "@/content/infra/reviews";
import { sitePath } from "@/lib/site-path";
import { ResourcesHeader } from "../resources-header";
import common from "../resources.module.css";
import styles from "./textbook.module.css";
import { TopicIndex } from "./topic-index";

export const dynamic = "force-static";
export const metadata: Metadata = {
  title: "训练系统教材 · MIKU AI Infra Lab",
  description:
    "按计算机系统、GPU、PyTorch、集合通信、并行训练和 MoE 主线学习。从教材章节到工业源码与实机实验。",
};

export default function Textbook() {
  return (
    <main id="main-content" className={common.page}>
      <ResourcesHeader
        title="训练系统教材"
        description="跟着同一个训练步，从一个地址走到整组专家的参数更新。从教材正文逐章学习，在专题、工程与源码里核验同一件事。"
        sections={[
          { id: "bookshelf", name: "连续教材", count: books.length, unit: "本" },
          {
            id: "ordered-path",
            name: "训练科研主线",
            count: researchPath.length,
            unit: "篇",
          },
          {
            id: "knowledge-index",
            name: "知识点索引",
            count: catalog.length + chapters.length,
            unit: "篇",
          },
        ]}
      />
      <Layers />
      <BookShelf />
      <aside className={styles.feature}>
        <div>
          <p className={styles.overline}>贯穿案例 · 两进程 Gloo</p>
          <h2>一轮 MoE 训练，从 token 到梯度</h2>
          <p>
            两个进程持有不同的专家。跟着三行输入做一次真实交换，找出每个专家收到的输入、上游梯度和最终更新。
          </p>
        </div>
        <a className={styles.cta} href={sitePath("/infra/textbook/moe-step/")}>
          进入分步案例 →
        </a>
      </aside>
      <section id="volumes" className={common.section}>
        <div className={common.sectionHeading}>
          <h2>按已有专题复习</h2>
          <p>
            前七册围绕训练系统科研展开。第八册可选读，其中 KV
            缓存与预填充两章也是科研测量课的先修，用来练习区分容量、延迟和吞吐。
          </p>
        </div>
        <nav className={styles.chapterNav} aria-label="教材分册">
          {volumes.map((v, i) => (
            <a href={"#volume-" + v.id} key={v.id}>
              {i + 1} · {v.title}
            </a>
          ))}
        </nav>
        {volumes.map((v, i) => (
          <article id={"volume-" + v.id} className={styles.volume} key={v.id}>
            <p className={styles.overline}>
              第 {i + 1} 册 · {v.id === "serving" ? "选修" : "训练主线"}
            </p>
            <h3>{v.title}</h3>
            <p className={styles.question}>{v.question}</p>
            <p>{v.principle}</p>
            <div className={styles.example}>
              <strong>纸笔走查</strong>
              <p>{v.example}</p>
            </div>
            <details>
              <summary>本册核心章节 · {v.core.length} 篇</summary>
              <ol>
                {v.core.map((id) => (
                  <li key={id}>
                    <a href={sitePath(lessonPath(id))}>{reviews[id].standardTitle}</a>
                  </li>
                ))}
              </ol>
            </details>
            <p className={styles.outcome}>
              <b>读完能做什么</b> {v.outcome}
            </p>
          </article>
        ))}
      </section>
      <section id="ordered-path" className={common.section}>
        <div className={common.sectionHeading}>
          <h2>完整训练科研路径</h2>
          <p>
            按先修依赖插入必要的桥接课程，同一课只读一次。课文末尾可以沿这条顺序继续，也可回到所在分册。
          </p>
        </div>
        <details className={styles.indexGroup}>
          <summary>展开按先修排序的 {researchPath.length} 课</summary>
          <ol>
            {researchPath.map((id) => (
              <li key={id}>
                <a href={sitePath(lessonPath(id))}>{reviews[id].standardTitle}</a>
              </li>
            ))}
          </ol>
        </details>
        <div className={styles.destinations}>
          {[
            ["核对工业实现", "/infra/source/"],
            ["复算实机数据", "/infra/benchmarks/"],
            ["编程与考试", "/infra/practice/"],
          ].map(([l, p]) => (
            <a href={sitePath(p)} key={p}>
              {l} →
            </a>
          ))}
        </div>
      </section>
      <p className={styles.outcome}>
        熟悉 AIInfraGuide
        的目录？可按其中的学习路线、前置基础、CUDA、分布式训练和推理五组主题逐项定位本站章节。{" "}
        <a href={sitePath("/infra/atlas/#reading-map")}>打开主题对照表 →</a>
      </p>
      <section id="knowledge-index" className={common.section}>
        <div className={common.sectionHeading}>
          <h2>知识点索引</h2>
          <p>
            用技术名或问题查找教材章节与配套专题。选择一本教材，可以只看该书中出现这个概念的位置。
          </p>
        </div>
        <TopicIndex
          entries={[
            ...chapters.map((e) => ({
              id: e.key,
              title: e.chapter.title,
              question: e.chapter.lead,
              concepts: e.chapter.concepts,
              volume: "book-" + e.book.id,
              path: e.path,
            })),
            ...textbookEntries,
          ]}
          groups={[
            ...books.map((b) => ({ id: "book-" + b.id, title: "教材 · " + b.title })),
            ...volumes.map(({ id, title }) => ({ id, title: "专题 · " + title })),
          ]}
        />
      </section>
    </main>
  );
}
