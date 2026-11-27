import { sitePath } from "@/lib/site-path";
import styles from "../../reader.module.css";

export default function MissingCourse() {
  return (
    <main id="main-content" className={styles.missing}>
      <p className={styles.english}>404 / Course not found</p>
      <h1>找不到这节课</h1>
      <p>这个地址没有对应的教材章节。可以从学习路线中找到已发布的课程。</p>
      <a href={sitePath("/infra/#curriculum")}>返回课程目录 →</a>
    </main>
  );
}
