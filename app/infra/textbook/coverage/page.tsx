import { EditorialReview } from "./review";
import type { Metadata } from "next";
import {
  books,
  bookPath,
  chapters,
  chaptersForLesson,
} from "@/content/infra/books/library";
import { readingMap } from "@/content/infra/reading-map";
import { lessons, lessonPath } from "@/content/infra/catalog";
import { modules } from "@/content/infra/modules";
import { reviews } from "@/content/infra/reviews";
import { sitePath } from "@/lib/site-path";
import { Links } from "../../books/library-ui";
import s from "../../books/library.module.css";
export const dynamic = "force-static";
export const metadata: Metadata = { title: "教材覆盖与编校记录 · MIKU AI Infra Lab" };
export default function Coverage() {
  return (
    <main className={s.page} id="main-content">
      <nav className={s.crumbs} aria-label="阅读位置">
        <a href={sitePath("/infra/textbook/")}>教材书架</a> / 教材覆盖与编校记录
      </nav>
      <header className={s.hero}>
        <h1>教材覆盖与编校记录</h1>
        <p>
          从原课程或参考目录查到实际写成的章节，再检查哪些环节有源码、数值对照或设备观测。映射表示该章建立或应用了相应知识，学习效果还需要读者独立做题与实现来评价。
        </p>
      </header>
      <EditorialReview />
      <h2>从原专题返回连续教材</h2>
      <p>
        按原课程模块查找。一本书可以在不同阶段再次使用同一专题，例如先读指针寿命，再读设备地址的返回路径。
      </p>
      {modules.map((m) => (
        <details className={s.prior} key={m.id}>
          <summary>{m.name}</summary>
          <div className={s.tableBox}>
            <table>
              <thead>
                <tr>
                  <th scope="col">现有专题</th>
                  <th scope="col">相关教材正文</th>
                </tr>
              </thead>
              <tbody>
                {lessons
                  .filter((l) => l.module === m.id)
                  .map((l) => (
                    <tr key={l.id}>
                      <th scope="row">
                        <a href={sitePath(lessonPath(l.id))}>
                          {reviews[l.id].standardTitle}
                        </a>
                      </th>
                      <td>
                        <Links
                          items={chaptersForLesson(l.id).map((e) => ({
                            title: e.chapter.title,
                            url: e.path,
                          }))}
                        />
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </details>
      ))}
      <h2>参考目录与本站章节的对应</h2>
      <p>
        2026 年 11 月 28 日核对 AIInfraGuide
        的学习路线、前置基础、CUDA、分布式训练和推理目录。有些入口是导读，有些对应多个主题。可点开原页，按条比较覆盖范围。
      </p>
      {readingMap.map((g) => (
        <details key={g.group} className={s.prior}>
          <summary>
            {g.group} · {g.entries.length} 个参考入口
          </summary>
          <div className={s.tableBox}>
            <table>
              <thead>
                <tr>
                  <th scope="col">原始目录</th>
                  <th scope="col">从本站哪章进入</th>
                </tr>
              </thead>
              <tbody>
                {g.entries.map((t) => {
                  const matches = chapters.filter((e) =>
                    e.chapter.lessons.some((id) => t.courses.includes(id)),
                  );
                  return (
                    <tr key={t.source}>
                      <th scope="row">
                        <a href={t.source}>{t.topic}</a>
                      </th>
                      <td>
                        <Links
                          items={matches.map((e) => ({
                            title: e.chapter.title,
                            url: e.path,
                          }))}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </details>
      ))}
      <h2>怎样证明自己学会了</h2>
      <div className={s.bookGrid}>
        {books
          .filter((b) => b.id !== "serving")
          .map((b) => (
            <article key={b.id}>
              <h3>
                <a href={sitePath(bookPath(b.id))}>{b.title}</a>
              </h3>
              <p>{b.outcome}</p>
            </article>
          ))}
      </div>
    </main>
  );
}
