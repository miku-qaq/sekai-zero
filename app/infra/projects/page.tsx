import type { Metadata } from "next";
import { ProjectsList } from "../books/library-ui";
import { sitePath } from "@/lib/site-path";
import s from "../books/library.module.css";
export const dynamic = "force-static";
export const metadata: Metadata = { title: "渐进式工程项目 · MIKU AI Infra Lab" };
export default function ProjectIndex() {
  return (
    <main id="main-content" className={s.page}>
      <nav className={s.crumbs} aria-label="阅读位置">
        <a href={sitePath("/infra/textbook/")}>教材书架</a> / 工程项目
      </nav>
      <header className={s.hero}>
        <h1>渐进式工程项目</h1>
        <p>
          每个项目沿用同一份代码和数据约定。先把最小正确版本跑通，再逐阶段引入并行、通信或优化。每一步都能检查自己的输出。
        </p>
      </header>
      <ProjectsList />
    </main>
  );
}
