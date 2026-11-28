import type { Metadata } from "next";
import { chaptersByKey } from "@/content/infra/books/library";
import { cudaStops, cudaWalkTitle } from "@/content/infra/books/cuda-walk";
import { sitePath } from "@/lib/site-path";
import s from "../../books/library.module.css";
import styles from "./walk.module.css";
export const dynamic = "force-static";
export const metadata: Metadata = {
  title: cudaWalkTitle + " · MIKU AI Infra Lab",
  description:
    "一条可以逐步动手的 CUDA 入门路径，从自己编译向量加、验证尾块和访存，走到编写、验证和测量共享内存 GEMM。",
};
export default function CudaWalk() {
  return (
    <main id="main-content" className={s.page}>
      <nav aria-label="阅读位置" className={s.crumbs}>
        <a href={sitePath("/infra/textbook/")}>教材书架</a> / CUDA 实作路线
      </nav>
      <header className={s.hero}>
        <h1 className={styles.title}>{cudaWalkTitle}</h1>
        <p>
          第一次学 CUDA 时，先把 35 个数正确交给
          GPU，再把一个二维输出写对。沿这条路线，每次只改变一件事，最后用自己的矩阵乘和同一份参考答案比较。
        </p>
        <a
          className={s.download}
          href={sitePath(chaptersByKey.get(cudaStops[0].key)!.path)}
        >
          从第一个并行循环开始
        </a>
      </header>
      <div className={s.bookBody}>
        <section>
          <h2>按顺序读与做</h2>
          <ol className={styles.stations}>
            {cudaStops.map(({ key, action, check, link }) => {
              const entry = chaptersByKey.get(key)!;
              return (
                <li key={key} id={entry.chapter.id}>
                  <h3>
                    <a href={sitePath(entry.path)}>{entry.chapter.title}</a>
                  </h3>
                  <p>{action}</p>
                  <p>
                    <strong>读完自查 </strong>
                    {check}
                  </p>
                  {link && (
                    <a
                      href={sitePath(link.url)}
                      download={link.url.endsWith(".cu") || undefined}
                    >
                      {link.title} →
                    </a>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
        <aside className={s.aside + " " + styles.setup}>
          <h2>开始前准备什么</h2>
          <p>
            如果还没写过 C++
            循环，先用普通电脑把三个整数相加，再看函数如何通过指针修改一个值。
          </p>
          <p>
            <a href={sitePath("/infra/books/systems/first-program/")}>
              补 C++ 循环和函数
            </a>{" "}
            ·{" "}
            <a href={sitePath("/infra/books/systems/address-and-owner/")}>
              补指针与地址
            </a>
          </p>
          <h3>手边没有 NVIDIA GPU</h3>
          <p>
            普通电脑可以运行矩阵地址练习，在网页上逐线程推演，并复算已公开的 GPU
            原始计时。需要实际编译和执行内核时，把同一份工程带到配有 NVIDIA GPU、驱动与
            Toolkit 的机器上。
          </p>
          <p>
            <a href={sitePath("/infra/projects/operators/#stage-4")}>
              打开工程与可复制命令
            </a>
          </p>
        </aside>
      </div>
    </main>
  );
}
