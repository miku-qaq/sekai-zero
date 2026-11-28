import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  books,
  chapterPath,
  projects,
  projectPath,
} from "@/content/infra/books/library";
import { cudaWalkPath, cudaWalkTitle } from "@/content/infra/books/cuda-walk";
import { sitePath } from "@/lib/site-path";
import { BookContents } from "../library-ui";
import s from "../library.module.css";
type Params = { params: Promise<{ book: string }> };
export const dynamic = "force-static";
export function generateStaticParams() {
  return books.map(({ id }) => ({ book: id }));
}
export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const p = await params;
  const book = books.find((b) => b.id === p.book);
  return {
    title: (book?.title ?? "教材") + " · MIKU AI Infra Lab",
    description: book?.intro,
  };
}
export default async function BookPage({ params }: Params) {
  const p = await params;
  const book = books.find((b) => b.id === p.book);
  if (!book) notFound();
  const project = projects.find((v) => v.id === book.project)!;
  return (
    <main id="main-content" className={s.page}>
      <nav className={s.crumbs} aria-label="阅读位置">
        <a href={sitePath("/infra/textbook/#bookshelf")}>教材书架</a>
        <span>/</span>
        {book.domain}
      </nav>
      <header className={s.hero}>
        <p className={s.eyebrow}>{book.domain} · 系统教材</p>
        <h1>{book.title}</h1>
        <p>{book.intro}</p>
        <p>
          <strong>读完能完成的任务 </strong>
          {book.outcome}
        </p>
      </header>
      <div className={s.bookBody}>
        <section>
          <h2>全书目录</h2>
          <BookContents book={book} />
        </section>
        <aside className={s.aside}>
          <h2>阅读与实践</h2>
          {["gpu", "cuda", "performance"].includes(book.id) && (
            <p>
              <a href={sitePath(cudaWalkPath)}>{cudaWalkTitle}</a>
            </p>
          )}
          <a href={sitePath(chapterPath(book.id, book.parts[0].chapters[0].id))}>
            阅读第一章
          </a>
          <p>
            <a href={sitePath(projectPath(project.id))}>{project.title}</a>
          </p>
        </aside>
      </div>
    </main>
  );
}
