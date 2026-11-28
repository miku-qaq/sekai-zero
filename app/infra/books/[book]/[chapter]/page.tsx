import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  books,
  bookPath,
  chapters,
  chaptersByKey,
  projects,
  projectPath,
} from "@/content/infra/books/library";
import { cudaWalkPath, cudaStops } from "@/content/infra/books/cuda-walk";
import { ThreadLab } from "../../../textbook/cuda-gemm/thread-lab";
import { lessons, lessonPath } from "@/content/infra/catalog";
import { activities } from "@/content/infra/interactives";
import { papers } from "@/content/infra/papers";
import { sourceTrails } from "@/content/infra/source-trails";
import { reviews } from "@/content/infra/reviews";
import { LessonSimulator } from "../../../simulator";
import { CourseProgress } from "../../../progress";
import { BookContents, Links } from "../../library-ui";
import { sitePath } from "@/lib/site-path";
import s from "../../library.module.css";
type Params = { params: Promise<{ book: string; chapter: string }> };
export const dynamic = "force-static";
export function generateStaticParams() {
  return chapters.map((e) => ({ book: e.book.id, chapter: e.chapter.id }));
}
export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const p = await params;
  const e = chaptersByKey.get(p.book + "/" + p.chapter);
  return {
    title: e ? e.chapter.title + " · " + e.book.title : "教材章节",
    description: e?.chapter.lead,
  };
}
export default async function ChapterPage({ params }: Params) {
  const p = await params;
  const entry = chaptersByKey.get(p.book + "/" + p.chapter);
  if (!entry) notFound();
  const { book, chapter, part, partIndex } = entry;
  const walkIndex = cudaStops.findIndex((stop) => stop.key === entry.key);
  const nextStop = walkIndex >= 0 ? cudaStops[walkIndex + 1] : undefined;
  const sequence = chapters.filter((x) => x.book.id === book.id);
  const nextBook = books[books.findIndex((b) => b.id === book.id) + 1];
  const index = sequence.indexOf(entry);
  const prev = sequence[index - 1],
    next = sequence[index + 1];
  const prereqs = [
    ...new Set([...(chapter.prerequisites ?? []), ...(prev ? [prev.key] : [])]),
  ].map((key) => chaptersByKey.get(key)!);
  const project = projects.find((v) => v.id === book.project)!;
  const deepDives = lessons.filter((l) => chapter.lessons.includes(l.id));
  const simulations = activities.filter((a) => chapter.lessons.includes(a.lesson));
  const research = papers.filter((p) =>
    deepDives.some((l) => l.id === p.lesson || l.papers?.includes(p.id)),
  );
  const source = sourceTrails.filter((t) =>
    t.lessons.some((id) => chapter.lessons.includes(id)),
  );
  return (
    <main id="main-content" className={s.page}>
      <nav className={s.crumbs} aria-label="阅读位置">
        <a href={sitePath("/infra/textbook/#bookshelf")}>教材书架</a>
        <span>/</span>
        <a href={sitePath(bookPath(book.id))}>{book.title}</a>
        <span>/</span>第 {index + 1} 章
      </nav>
      <div className={s.readerGrid}>
        <aside className={s.sidebar}>
          <h2>{book.title}</h2>
          <BookContents book={book} active={chapter.id} />
        </aside>
        <article className={s.article}>
          <details className={s.mobileContents}>
            <summary>展开全书目录</summary>
            <BookContents book={book} active={chapter.id} />
          </details>
          <header>
            <p className={s.eyebrow}>
              第 {partIndex + 1} 篇 · {part.title}
            </p>
            <h1>{chapter.title}</h1>
            <p className={s.lead}>{chapter.lead}</p>
            {walkIndex >= 0 && (
              <a href={sitePath(cudaWalkPath + "#" + chapter.id)}>
                CUDA 实作路线 · 第 {walkIndex + 1} 步 / {cudaStops.length}
              </a>
            )}
          </header>
          {prereqs.length > 0 && (
            <details className={s.prior}>
              <summary>阅读前需要掌握的章节</summary>
              <Links
                items={prereqs.map((e) => ({ title: e.chapter.title, url: e.path }))}
              />
            </details>
          )}
          <ul aria-label="本章知识点" className={s.terms}>
            {chapter.concepts.map((c) => (
              <li key={c}>
                <a
                  href={
                    sitePath("/infra/textbook/") +
                    "?q=" +
                    encodeURIComponent(c) +
                    "#knowledge-index"
                  }
                >
                  {c}
                </a>
              </li>
            ))}
          </ul>
          <nav className={s.within} aria-label="本章目录">
            <b>本章内容</b>
            <ol>
              {chapter.sections.map((a, i) => (
                <li key={a.title}>
                  <a href={"#section-" + (i + 1)}>{a.title}</a>
                </li>
              ))}
              {entry.key === "cuda/gemm-reuse" && (
                <li>
                  <a href="#thread-lab">跟着一个线程走完 GEMM</a>
                </li>
              )}
              {simulations.length > 0 && (
                <li>
                  <a href="#experiment">交互推演</a>
                </li>
              )}
              <li>
                <a href="#practice">总结、推演与动手验证</a>
              </li>
            </ol>
          </nav>
          {chapter.sections.map((section, i) => (
            <section id={"section-" + (i + 1)} key={section.title}>
              <h2>{section.title}</h2>
              {section.paragraphs.map((text) => (
                <p key={text}>{text}</p>
              ))}
              {section.formula && (
                <div className={s.equation} aria-label="公式">
                  {section.formula}
                </div>
              )}
              {section.code && (
                <figure className={s.code}>
                  <figcaption>{section.code.language}</figcaption>
                  <pre>
                    <code>{section.code.source}</code>
                  </pre>
                </figure>
              )}
              {section.table && (
                <div className={s.tableBox}>
                  <table>
                    <caption>{section.title} · 对照表</caption>
                    <thead>
                      <tr>
                        {section.table.headings.map((h, n) => (
                          <th key={n} scope="col">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {section.table.rows.map((r, n) => (
                        <tr key={n}>
                          {r.map((v, i) =>
                            i === 0 ? (
                              <th key={i} scope="row">
                                {v}
                              </th>
                            ) : (
                              <td key={i}>{v}</td>
                            ),
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <nav className={s.sectionNav} aria-label={"第 " + (i + 1) + " 节翻页"}>
                {i > 0 && <a href={"#section-" + i}>上一节</a>}
                <a
                  href={
                    i + 1 < chapter.sections.length
                      ? "#section-" + (i + 2)
                      : "#practice"
                  }
                >
                  {i + 1 < chapter.sections.length ? "下一节" : "进入练习"}
                </a>
              </nav>
            </section>
          ))}
          {entry.key === "cuda/gemm-reuse" && <ThreadLab />}
          {simulations.length > 0 && (
            <section id="experiment">
              <h2>用模型检验本章推理</h2>
              <LessonSimulator
                options={simulations.map(({ id, family, title, path }) => ({
                  id,
                  family,
                  title,
                  path,
                }))}
              />
            </section>
          )}
          <section id="practice">
            <h2>总结、推演与动手验证</h2>
            <p>{chapter.summary}</p>
            <div className={s.question}>
              <h3>先独立推演</h3>
              <p>{chapter.exercise.question}</p>
              <details>
                <summary>核对思路与结果</summary>
                <p>{chapter.exercise.answer}</p>
              </details>
            </div>
            <h3>动手验证</h3>
            <p>{chapter.task}</p>
            {chapter.links?.length ? <Links items={chapter.links} /> : null}
          </section>
          <section id="connections">
            <h2>从这一章继续</h2>
            <h3>专题精讲</h3>
            <Links
              items={deepDives.map((l) => ({
                title: reviews[l.id].standardTitle,
                url: lessonPath(l.id),
              }))}
            />
            {simulations.length > 0 && (
              <>
                <h3>交互实验</h3>
                <Links
                  items={simulations.map((a) => ({ title: a.title, url: a.path }))}
                />
              </>
            )}
            <h3>渐进式工程</h3>
            <a href={sitePath(projectPath(project.id))}>{project.title}</a>
            {source.length > 0 && (
              <>
                <h3>跟读工业调用链</h3>
                <Links
                  items={source.map((t) => ({
                    title: t.title,
                    url: "/infra/source/#" + t.id,
                  }))}
                />
              </>
            )}
            {research.length > 0 && (
              <>
                <h3>相关论文与实验</h3>
                <Links
                  items={research.map((p) => ({
                    title: p.name,
                    url: "/infra/research/#paper-" + p.id,
                  }))}
                />
              </>
            )}
            <h3>本章原始资料</h3>
            <Links items={chapter.sources} />
          </section>
          <CourseProgress id={"book-" + book.id + "-" + chapter.id} />
          {walkIndex >= 0 && (
            <aside className={s.prior} aria-label="实作路线自查">
              <strong>本步做完了吗？</strong>
              <p>{cudaStops[walkIndex].check}</p>
              {nextStop ? (
                <a href={sitePath(chaptersByKey.get(nextStop.key)!.path)}>
                  实作下一步 · {chaptersByKey.get(nextStop.key)!.chapter.title}
                </a>
              ) : (
                <a href={sitePath("/infra/projects/operators/#stage-4")}>
                  到工程中验收自己的 GEMM
                </a>
              )}
            </aside>
          )}
          <nav className={s.turn} aria-label="连续阅读">
            {prev ? (
              <a href={sitePath(prev.path)}>
                <small>上一章</small>
                {prev.chapter.title}
              </a>
            ) : (
              <a href={sitePath(bookPath(book.id))}>
                <small>本书起点</small>全书目录
              </a>
            )}
            {next ? (
              <a href={sitePath(next.path)}>
                <small>下一章</small>
                {next.chapter.title}
              </a>
            ) : (
              <a href={sitePath(projectPath(project.id))}>
                <small>读完本书</small>进入对应工程
              </a>
            )}
          </nav>
          {!next && nextBook && (
            <p className={s.prior}>
              书架的下一本{nextBook.id === "serving" ? "（选读）" : ""} ·{" "}
              <a href={sitePath(bookPath(nextBook.id))}>{nextBook.title}</a>
            </p>
          )}
        </article>
      </div>
    </main>
  );
}
