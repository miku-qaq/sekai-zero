import Image from "next/image";
import type { Metadata } from "next";
import { catalog, lessonPath } from "@/content/infra/catalog";
import { activities } from "@/content/infra/interactives";
import { modules } from "@/content/infra/modules";
import { papers } from "@/content/infra/papers";
import { sitePath } from "@/lib/site-path";
import { ProgressDashboard } from "./progress";
import styles from "./infra.module.css";

export const dynamic = "force-static";
export const metadata: Metadata = {
  title: "MIKU AI Infra Lab",
  description:
    "SEKAI ZERO 的 AI 基础设施教学中心。从 C++ 指针开始，动手学习 CUDA 算子、分布式训练与 MoE 系统。",
};
const routes = [
  {
    name: "GPU 编程",
    summary: "从对象地址到线程寻址",
    courses: ["pointers", "cuda-model", "cuda-memory"],
  },
  {
    name: "算子优化",
    summary: "从访问模式到矩阵乘法",
    courses: ["memory-access", "roofline", "gemm"],
  },
  {
    name: "分布式与 MoE",
    summary: "从规约到专家调度",
    courses: ["collectives", "parallel-strategies", "moe-routing"],
  },
];
export default function InfraHome() {
  const recent = [...catalog]
    .sort(
      (a, b) =>
        b.updated.localeCompare(a.updated) || catalog.indexOf(b) - catalog.indexOf(a),
    )
    .slice(0, 3);
  return (
    <main id="main-content" className={styles.home}>
      <section className={styles.hero}>
        <div className={styles.heroText}>
          <p className={styles.kicker}>
            SEKAI ZERO <span>/</span> 技术教学中心
          </p>
          <h1>
            <em>MIKU</em>
            <br />
            AI Infra Lab<span>.</span>
          </h1>
          <p className={styles.tagline}>从一行 CUDA，到万卡集群。</p>
          <p className={styles.englishTag} lang="en">
            From a Single Kernel to Massive Intelligence.
          </p>
          <p className={styles.intro}>
            从画出一个指针开始，编写 CUDA 算子，测量性能，再沿着张量读懂分布式训练与
            MoE。
          </p>
          <div className={styles.actions}>
            <a className={styles.primary} href={sitePath(lessonPath("pointers"))}>
              开始第一课
            </a>
            <a href={sitePath("/infra/labs/")}>进入交互实验室</a>
          </div>
        </div>
        <figure className={styles.cover}>
          <Image
            unoptimized
            priority
            src={sitePath("/characters/miku-v1.webp")}
            width={600}
            height={900}
            alt="青绿色双马尾的初音未来，教学中心的导读角色"
          />
          <figcaption>
            <span>MIKU 导读</span>
            <strong>先画出地址，再写第一行 kernel。</strong>
          </figcaption>
        </figure>
      </section>
      <div className={styles.countStrip}>
        {[
          [catalog.length, "篇可读课程"],
          [activities.length, "个分步模拟"],
          [catalog.filter((c) => c.file).length, "份实验源码"],
          [papers.length, "篇研究论文"],
        ].map(([n, label]) => (
          <span key={label}>
            <b>{n}</b>
            {label}
          </span>
        ))}
      </div>
      <section className={styles.section} aria-labelledby="paths-title">
        <div className={styles.sectionHead}>
          <div>
            <p className={styles.kicker}>LEARNING PATHS</p>
            <h2 id="paths-title">从哪里开始学？</h2>
          </div>
          <a href={sitePath("/infra/atlas/")}>查看知识依赖</a>
        </div>
        <div className={styles.paths}>
          {routes.map((r) => (
            <article key={r.name}>
              <h3>{r.name}</h3>
              <p>{r.summary}</p>
              <ol>
                {r.courses.map((id) => (
                  <li key={id}>
                    <a href={sitePath(lessonPath(id))}>
                      {catalog.find((c) => c.id === id)?.title}
                    </a>
                  </li>
                ))}
              </ol>
            </article>
          ))}
        </div>
      </section>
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
        <ProgressDashboard courses={catalog.map(({ id, title }) => ({ id, title }))} />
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
        教学内容与动手实验收录在本中心。站长的学习过程与实验记录见{" "}
        <a href={sitePath("/study/")}>个人学习笔记</a>。
      </aside>
    </main>
  );
}
