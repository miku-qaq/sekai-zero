import type { Metadata } from "next";
import { sitePath } from "@/lib/site-path";
import { reviews } from "@/content/infra/reviews";
import { sourceTrails } from "@/content/infra/source-trails";
import styles from "./source.module.css";
import { SourceReader } from "./source-reader";

export const dynamic = "force-static";
export const metadata: Metadata = {
  title: "工业源码阅读器 · MIKU AI Infra Lab",
  description:
    "用固定提交逐行跟踪梯度桶、环归约、专家分派与 GEMM 主循环，核对张量的输入、中间状态和去向。",
};

export default function SourcePage() {
  const courseTitles = Object.fromEntries(
    sourceTrails.flatMap((t) => t.lessons.map((id) => [id, reviews[id].standardTitle])),
  );
  return (
    <main id="main-content" className={styles.page}>
      <nav aria-label="面包屑" className={styles.crumb}>
        <a href={sitePath("/infra/")}>教学中心</a> / 工业源码阅读器
      </nav>
      <header className={styles.header}>
        <div>
          <h1>工业源码阅读器</h1>
          <p>
            选一条调用链，带着同一个小例查看关键代码行，追踪它怎样改变梯度、数据块或
            token 的去向。
          </p>
        </div>
        <div className={styles.editions}>
          <a
            className={styles.download}
            href={sitePath("/infra-source/reader.zip")}
            download
          >
            下载离线阅读本 <small>ZIP</small>
          </a>
          <a href={sitePath("/infra-source/reader.html")}>在线阅读单页版</a>
          <small>解压后打开 reader.html 即可离线阅读。</small>
        </div>
      </header>
      <SourceReader trails={sourceTrails} courseTitles={courseTitles} />
    </main>
  );
}
