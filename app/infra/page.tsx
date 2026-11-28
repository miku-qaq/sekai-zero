import Image from "next/image";
import type { Metadata } from "next";
import { catalog, lessonPath } from "@/content/infra/catalog";
import { learningPaths } from "@/content/infra/learning-paths";
import { PredictionLab } from "./predict";
import { activities } from "@/content/infra/interactives";
import { modules } from "@/content/infra/modules";
import { papers } from "@/content/infra/papers";
import { sitePath } from "@/lib/site-path";
import { chapters } from "@/content/infra/books/library";
import { ProgressDashboard } from "./progress";
import styles from "./infra.module.css";
import cover from "./lab-cover.module.css";
import { AddressCard } from "./address-card";

export const dynamic = "force-static";
export const metadata: Metadata = {
  title: "MIKU AI Infra Lab",
  description:
    "SEKAI ZERO 的 AI 基础设施教学中心。用可手算的例题、可运行的实验与源码导读，学习大模型计算、CUDA、分布式训练和推理服务。",
};
export default function InfraHome() {
  const recent = [...catalog]
    .sort(
      (a, b) =>
        b.updated.localeCompare(a.updated) || catalog.indexOf(b) - catalog.indexOf(a),
    )
    .slice(0, 3);
  return (
    <main id="main-content" className={styles.home}>
      <section className={cover.spread} aria-labelledby="lab-title">
        <div className={cover.introduction}>
          <h1 id="lab-title" aria-label="MIKU AI Infra Lab">
            <em>MIKU</em>
            <span>AI Infra Lab.</span>
          </h1>
          <div className={cover.tagline}>
            <p>从一行 CUDA，到万卡集群。</p>
            <small lang="en">From a Single Kernel to Massive Intelligence.</small>
          </div>
          <p className={cover.lead}>
            从一个内存地址、一个 token 开始，亲手推导 CUDA
            算子、分布式训练与推理服务中的计算和通信。
          </p>
          <div className={cover.links}>
            <a href="#learning-paths">
              选择学习路线 <span aria-hidden="true">↓</span>
            </a>
            <a href="#learning-progress">我的学习进度</a>
          </div>
        </div>
        <div className={cover.portrait}>
          <Image
            unoptimized
            priority
            src={sitePath("/characters/miku-v1.webp")}
            width={1024}
            height={1536}
            alt="初音未来在手绘音符间回头，伸手邀请读者进入学习路线"
          />
        </div>
        <AddressCard />
      </section>
      <section
        id="learning-paths"
        className={styles.section}
        aria-labelledby="paths-title"
      >
        <div className={styles.sectionHead}>
          <div>
            <p className={styles.kicker}>LEARNING PATHS</p>
            <h2 id="paths-title">从哪里开始学？</h2>
          </div>
          <a href={sitePath("/infra/atlas/")}>查看知识依赖</a>
        </div>
        <div className={styles.paths}>
          {learningPaths.map((r) => (
            <article id={"path-" + r.id} key={r.id}>
              <h3>{r.name}</h3>
              <p>{r.summary}</p>
              <details>
                <summary>查看 {r.courses.length} 课路线</summary>
                <ol>
                  {r.courses.map((id) => (
                    <li key={id}>
                      <a href={sitePath(lessonPath(id))}>
                        {catalog.find((c) => c.id === id)?.title}
                      </a>
                    </li>
                  ))}
                </ol>
              </details>
            </article>
          ))}
        </div>
      </section>
      <nav className={styles.studyTools} aria-label="学习与研究工具">
        {[
          ["系统教材", "按先修顺序学习训练系统", "/infra/textbook/"],
          ["源码阅读器", "逐行跟读四条工业调用链", "/infra/source/"],
          ["实测与复现", "核对真实样本和测量边界", "/infra/benchmarks/"],
          ["编程与考试", "运行代码并检查薄弱环节", "/infra/practice/"],
        ].map(([name, desc, path]) => (
          <a key={path} href={sitePath(path)}>
            <strong>{name} →</strong>
            <span>{desc}</span>
          </a>
        ))}
      </nav>
      <div className={styles.countStrip}>
        {[
          [catalog.length, "篇可读课程"],
          [activities.length, "个分步模拟"],
          [
            new Set(catalog.flatMap((c) => (c.file ? [c.file] : []))).size,
            "份实验源码",
          ],
          [papers.length, "篇研究论文"],
        ].map(([n, label]) => (
          <span key={label}>
            <b>{n}</b>
            {label}
          </span>
        ))}
      </div>
      <PredictionLab />
      <section className={styles.section} id="curriculum">
        <div className={styles.sectionHead}>
          <div>
            <p className={styles.kicker}>CURRICULUM</p>
            <h2>课程目录</h2>
          </div>
          <span>
            {modules.filter((m) => catalog.some((c) => c.module === m.id)).length} /{" "}
            {modules.length} 个模块已有教材
          </span>
        </div>
        <div className={styles.moduleGrid}>
          {modules.map((m) => {
            const group = catalog.filter((c) => c.module === m.id);
            return (
              <details key={m.id}>
                <summary>
                  <span className={styles.moduleId}>{m.id}</span>
                  <strong>{m.name}</strong>
                  <small>{group.length ? group.length + " 篇" : "规划中"}</small>
                </summary>
                <div>
                  <p>{m.outcome}</p>
                  <p className={styles.topics}>模块范围 · {m.topics.join(" / ")}</p>
                  {group.length > 0 && (
                    <ul>
                      {group.map((c) => (
                        <li key={c.id}>
                          <a href={sitePath(lessonPath(c.id))}>{c.title}</a>{" "}
                          <small>{c.minutes} 分钟</small>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </details>
            );
          })}
        </div>
      </section>
      <div className={styles.lower}>
        <ProgressDashboard
          courses={[
            ...catalog.map(({ id, title }) => ({ id, title })),
            ...chapters.map((e) => ({
              id: "book-" + e.book.id + "-" + e.chapter.id,
              title: e.book.title + " · " + e.chapter.title,
              path: e.path,
            })),
          ]}
        />
        <section className={styles.updates}>
          <p className={styles.kicker}>CHANGELOG</p>
          <h2>最近更新</h2>
          <ul>
            {recent.map((c) => (
              <li key={c.id}>
                <time dateTime={c.updated}>{c.updated}</time>
                <a href={sitePath(lessonPath(c.id))}>{c.title}</a>
              </li>
            ))}
          </ul>
          <a className={styles.textLink} href={sitePath("/infra/research/")}>
            进入论文与科研问题库
          </a>
        </section>
      </div>
      <aside className={styles.studyLink}>
        也在读 AIInfraGuide？
        <a href={sitePath("/infra/atlas/#reading-map")}>按参考站主题找本站课程</a>
        。站长的学习过程与实验记录见 <a href={sitePath("/study/")}>个人学习笔记</a>。
      </aside>
    </main>
  );
}
