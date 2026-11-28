import {
  books,
  bookPath,
  chapters,
  projectPath,
  projects,
  type ChapterEntry,
} from "@/content/infra/books/library";
import { cudaWalkPath, cudaWalkTitle } from "@/content/infra/books/cuda-walk";
import type { Book, ReadingLink } from "@/content/infra/books/types";
import { sitePath } from "@/lib/site-path";
import styles from "./library.module.css";

export function Links({ items }: { items: ReadingLink[] }) {
  return (
    <ul className={styles.links}>
      {items.map((item) => (
        <li key={item.url}>
          <a
            href={sitePath(item.url)}
            download={
              (item.url.startsWith("/infra-textbook/") &&
                item.title.startsWith("下载")) ||
              undefined
            }
          >
            {item.title}
          </a>
        </li>
      ))}
    </ul>
  );
}

export function BookContents({ book, active }: { book: Book; active?: string }) {
  return (
    <nav aria-label="全书篇章目录" className={styles.contents}>
      {book.parts.map((part, i) => (
        <details
          key={part.title}
          open={!active || part.chapters.some((c) => c.id === active)}
        >
          <summary>
            第 {i + 1} 篇 · {part.title}
          </summary>
          <ol>
            {part.chapters.map((c) => (
              <li key={c.id}>
                <a
                  aria-current={c.id === active ? "page" : undefined}
                  href={sitePath(bookPath(book.id) + c.id + "/")}
                >
                  {c.title}
                </a>
              </li>
            ))}
          </ol>
        </details>
      ))}
    </nav>
  );
}
export function BookShelf() {
  return (
    <section id="bookshelf" aria-labelledby="bookshelf-title" className={styles.shelf}>
      <div className={styles.shelfIntro}>
        <h2 id="bookshelf-title">教材书架</h2>
        <p>
          第一次学可从 C/C++ 开始。已经能解释指针与数组布局，可以直接从 GPU 体系结构进入
          CUDA。每本书的目录只列出已有正文的章节。
        </p>
        <div className={styles.start}>
          <a href={sitePath("/infra/books/systems/first-program/")}>
            从第一个 C++ 程序开始
          </a>
          <a href={sitePath(cudaWalkPath)}>{cudaWalkTitle}</a>
          <a href={sitePath("/infra/projects/")}>按工程项目学习</a>
        </div>
      </div>
      <div className={styles.bookGrid}>
        {books.map((b) => (
          <article key={b.id}>
            <small>
              {b.domain} · {chapters.filter((e) => e.book.id === b.id).length} 章
            </small>
            <h3>
              <a href={sitePath(bookPath(b.id))}>{b.title}</a>
            </h3>
            <p>{b.outcome}</p>
          </article>
        ))}
      </div>
      <p className={styles.auditLink}>
        <a href={sitePath("/infra/textbook/coverage/")}>
          查看知识覆盖、复用关系与核验边界
        </a>
      </p>
    </section>
  );
}
export function ChapterList({ entries }: { entries: ChapterEntry[] }) {
  return (
    <Links
      items={entries.map((e) => ({
        title: e.book.title + " · " + e.chapter.title,
        url: e.path,
      }))}
    />
  );
}
export function Layers() {
  return (
    <nav aria-label="四层学习入口" className={styles.layers}>
      {[
        ["L1 系统教材", "按篇章从原理读到实现", "/infra/textbook/#bookshelf"],
        ["L2 专题精讲", "按问题找推导与反例", "/infra/#curriculum"],
        ["L3 工程项目", "分阶段构建并测试", "/infra/projects/"],
        ["L4 科研实验", "拆解论文、实测与假设", "/infra/books/research/"],
      ].map(([name, desc, url]) => (
        <a href={sitePath(url)} key={url}>
          <strong>{name}</strong>
          <span>{desc}</span>
        </a>
      ))}
    </nav>
  );
}
export function ProjectsList() {
  return (
    <div className={styles.projectCards}>
      {projects.map((p) => (
        <article key={p.id}>
          <h2>
            <a href={sitePath(projectPath(p.id))}>{p.title}</a>
          </h2>
          <p>{p.goal}</p>
          <small>{p.stages.length} 个工程阶段</small>
        </article>
      ))}
    </div>
  );
}
