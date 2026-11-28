import type { Metadata } from "next";
import { codingTasks, levels } from "@/content/infra/practice";
import { sitePath } from "@/lib/site-path";
import { ResourcesHeader } from "../resources-header";
import resources from "../resources.module.css";
import styles from "./practice.module.css";
import { Exam } from "./exam";

export const dynamic = "force-static";
export const metadata: Metadata = {
  title: "编程练习与技术考试 · MIKU AI Infra Lab",
  description:
    "用本地 Python 评测器实现张量寻址、集合通信和 MoE 路由，完成有解析的分级技术测验。",
};
const download = (file: string) => sitePath("/infra-practice/" + file);
export default function Practice() {
  return (
    <main id="main-content" className={resources.page}>
      <ResourcesHeader
        title="编程练习与技术考试"
        description="先实现一个可以验证的训练系统组件，再换一组输入检验自己。编程任务在本地运行，分级试卷可在浏览器内完成。"
        sections={[
          { id: "coding", name: "编程工坊", count: codingTasks.length, unit: "项" },
          { id: "exam", name: "技术考试", count: levels.length, unit: "级" },
        ]}
      />
      <section id="coding" className={resources.section} aria-labelledby="coding-head">
        <div className={resources.sectionHeading}>
          <h2 id="coding-head">编程工坊</h2>
          <p>
            将练习模板和评测器下载到同一目录。用 Python 3.9 或更高版本编辑
            training_tasks.py，从任意一项开始。Windows 可把命令里的 python3 换成 py -3。
          </p>
        </div>
        <div className={styles.downloads}>
          <a href={download("training_tasks.py")} download>
            下载练习模板 ↓
          </a>
          <a href={download("grade.py")} download>
            下载本地评测器 ↓
          </a>
        </div>
        {levels.map((level) => (
          <div className={styles.tier} key={level}>
            <h3>{level}练习</h3>
            <div className={styles.tasks}>
              {codingTasks
                .filter((t) => t.level === level)
                .map((t) => (
                  <article key={t.id} id={"task-" + t.id}>
                    <h4>{t.title}</h4>
                    <p>{t.skill}</p>
                    <code>{t.signature}</code>
                    <p>{t.contract}</p>
                    <div className={styles.example}>
                      <strong>先验算</strong>
                      <p>{t.example}</p>
                    </div>
                    <p>在两个文件所在目录运行</p>
                    <pre>python3 grade.py {t.id}</pre>
                    <details>
                      <summary>查看提示</summary>
                      <p>{t.hint}</p>
                    </details>
                    <a href={sitePath("/infra/course/" + t.lesson + "/")}>
                      回读相关机制
                    </a>
                  </article>
                ))}
            </div>
          </div>
        ))}
        <details className={styles.solutions}>
          <summary>完成后对照参考实现</summary>
          <p>
            评测器逐项列出通过与失败的输入。对照实现后，用{" "}
            <code>python3 grade.py all</code> 复跑全部 40
            个案例。要验证参考解，另建一个目录，放入 grade.py 和下载的
            solutions.py，将后者改名为 training_tasks.py，再运行同一命令。
          </p>
          <a href={download("solutions.py")} download>
            下载参考解 ↓
          </a>
        </details>
      </section>
      <section id="exam" className={resources.section} aria-labelledby="exam-head">
        <div className={resources.sectionHeading}>
          <h2 id="exam-head">技术考试</h2>
          <p>
            每级有 A、B
            两份平行试卷。交卷后查看每道题的推导，重做错题或换卷检测迁移能力。
          </p>
        </div>
        <Exam />
      </section>
    </main>
  );
}
