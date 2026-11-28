import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { books, bookPath, projects } from "@/content/infra/books/library";
import { sitePath } from "@/lib/site-path";
import { Links } from "../../books/library-ui";
import s from "../../books/library.module.css";
type Params = { params: Promise<{ id: string }> };
export const dynamic = "force-static";
export function generateStaticParams() {
  return projects.map((p) => ({ id: p.id }));
}
export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  const project = projects.find((p) => p.id === id);
  return {
    title: (project?.title ?? "工程项目") + " · MIKU AI Infra Lab",
    description: project?.goal,
  };
}
export default async function ProjectPage({ params }: Params) {
  const { id } = await params;
  const p = projects.find((p) => p.id === id);
  if (!p) notFound();
  return (
    <main id="main-content" className={s.page}>
      <nav className={s.crumbs} aria-label="阅读位置">
        <a href={sitePath("/infra/textbook/")}>教材书架</a> /{" "}
        <a href={sitePath("/infra/projects/")}>工程项目</a>
      </nav>
      <header className={s.hero}>
        <p className={s.eyebrow}>工程实战</p>
        <h1>{p.title}</h1>
        <p>{p.goal}</p>
        <a
          className={s.download}
          download
          href={sitePath("/infra-projects/" + id + ".zip")}
        >
          下载完整工程 ZIP
        </a>
      </header>
      <div className={s.bookBody}>
        <article className={s.article}>
          <h2>从这里开始</h2>
          <p>在下载文件夹执行下面命令，将工程解压到独立目录，然后按阶段操作。</p>
          <pre className={s.command}>
            <code>{"unzip " + p.id + ".zip -d " + p.id + "\ncd " + p.id}</code>
          </pre>
          <p>{p.setup}</p>
          <div className={s.prior}>
            <strong>实跑与验证范围</strong>
            <p>{p.verification}</p>
          </div>
          {p.stages.map((stage, i) => (
            <section key={stage.title} className={s.stage} id={"stage-" + (i + 1)}>
              <p className={s.eyebrow}>
                阶段 {i + 1} / {p.stages.length}
              </p>
              <h2>{stage.title}</h2>
              <p>{stage.rationale}</p>
              <ol>
                {stage.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
              <pre className={s.command}>
                <code>{stage.command}</code>
              </pre>
              <p>
                <strong>检查输出</strong> {stage.expect}
              </p>
              <details>
                <summary>结果不一致时怎样查</summary>
                <p>{stage.debug}</p>
              </details>
              <h3>修改任务</h3>
              <p>{stage.extension}</p>
              <Links
                items={stage.files.map((f) => ({
                  title: f,
                  url: "/infra-projects/" + id + "/" + f,
                }))}
              />
            </section>
          ))}
          <section id="materials">
            <h2>工程文件与原始资料</h2>
            <Links
              items={p.files.map((f) => ({
                title: f,
                url: "/infra-projects/" + id + "/" + f,
              }))}
            />
            <Links items={p.sources} />
          </section>
        </article>
        <aside className={s.aside}>
          <h2>工程目录</h2>
          <ol>
            {p.stages.map((v, i) => (
              <li key={v.title}>
                <a href={"#stage-" + (i + 1)}>
                  {i + 1} · {v.title}
                </a>
              </li>
            ))}
          </ol>
          <h2>关联教材</h2>
          <Links
            items={books
              .filter((b) => b.project === p.id)
              .map((b) => ({ title: b.title, url: bookPath(b.id) }))}
          />
          <a href={sitePath("/infra/research/#questions")}>用项目检验科研问题</a>
        </aside>
      </div>
    </main>
  );
}
