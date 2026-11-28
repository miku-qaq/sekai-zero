import { chaptersForLesson } from "@/content/infra/books/library";
import { ChapterList } from "../../books/library-ui";
import { courseEvidence, courseTraces } from "@/content/infra/course-evidence";
import { reviews, technicalReviewDate } from "@/content/infra/reviews";
import { volumeFor, researchPath } from "@/content/infra/textbook";
import { learningPaths } from "@/content/infra/learning-paths";
import Image from "next/image";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { catalog, lessons, lessonPath } from "@/content/infra/catalog";
import { modules } from "@/content/infra/modules";
import { papers } from "@/content/infra/papers";
import { activities } from "@/content/infra/interactives";
import { termAnchor, terms } from "@/content/infra/terms";
import type { Lesson } from "@/content/infra/types";
import { sitePath } from "@/lib/site-path";
import { CourseProgress } from "../../progress";
import { Equation } from "../../equation";
import { CodeBlock, LabSource } from "../../reader-code";
import { ReaderNav } from "../../reader-nav";
import { LessonSimulator } from "../../simulator";
import styles from "../../reader.module.css";

export const dynamic = "force-static";

type Params = { params: Promise<{ id: string }> };

export function generateStaticParams() {
  return lessons.map(({ id }) => ({ id }));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  const lesson = lessons.find((item) => item.id === id);
  if (!lesson) return { title: "找不到这节课" };
  return {
    title: reviews[id].standardTitle + " · MIKU AI Infra Lab",
    description: lesson.summary,
  };
}

const depths = { L1: "直觉", L2: "机制", L3: "推导与验证" };
const sectionId = (index: number) => "section-" + (index + 1);

function CourseTree({ lesson }: { lesson: Lesson }) {
  return (
    <ReaderNav className={styles.tree} title="课程目录">
      <a className={styles.allCourses} href={sitePath("/infra/#curriculum")}>
        查看完整学习路线 <span aria-hidden="true">↗</span>
      </a>
      {modules.map((module) => {
        const entries = catalog.filter((item) => item.module === module.id);
        if (!entries.length) return null;
        return (
          <details
            key={module.id}
            className={styles.treeModule}
            open={module.id === lesson.module}
          >
            <summary>
              <span>{module.id}</span> {module.name}
            </summary>
            <ul>
              {entries.map((item) => (
                <li key={item.id}>
                  <a
                    href={sitePath(lessonPath(item.id))}
                    aria-current={item.id === lesson.id ? "page" : undefined}
                  >
                    {item.title}
                  </a>
                </li>
              ))}
            </ul>
          </details>
        );
      })}
    </ReaderNav>
  );
}

function ChapterContents({ lesson }: { lesson: Lesson }) {
  const anchors = [
    { id: "goals", title: "学习目标" },
    ...lesson.sections.map((section, i) => ({
      id: sectionId(i),
      title: section.title,
    })),
    ...(activities.some((a) => a.lesson === lesson.id)
      ? [{ id: "simulator", title: "交互实验" }]
      : []),
    ...(lesson.lab ? [{ id: "lab", title: "上机实验" }] : []),
    { id: "exercise", title: "课后自测" },
    { id: "technical-check", title: "原理核验与边界" },
    { id: "references", title: "参考与延伸" },
  ];
  return (
    <ReaderNav className={styles.toc} title="本页目录" trackSections>
      <ul>
        {anchors.map((anchor) => (
          <li key={anchor.id}>
            <a href={"#" + anchor.id}>{anchor.title}</a>
          </li>
        ))}
      </ul>
    </ReaderNav>
  );
}

function LessonLinks({ ids }: { ids: string[] }) {
  return (
    <ul className={styles.linkList}>
      {ids.map((id) => {
        const entry = catalog.find((item) => item.id === id);
        return entry ? (
          <li key={id}>
            <a href={sitePath(lessonPath(id))}>{entry.title}</a>
          </li>
        ) : null;
      })}
    </ul>
  );
}

function Mentor({ text }: { text: string }) {
  return (
    <aside className={styles.mentor} aria-label="MIKU 导师提示">
      <div className={styles.mentorPortrait}>
        <Image
          src={sitePath("/characters/companions/miku-v1.webp")}
          alt=""
          width={68}
          height={68}
          unoptimized
        />
      </div>
      <div>
        <h3>MIKU 导师提示</h3>
        <p>{text}</p>
      </div>
    </aside>
  );
}

function LessonSection({
  section,
  index,
}: {
  section: Lesson["sections"][number];
  index: number;
}) {
  return (
    <section id={sectionId(index)} className={styles.section}>
      <p className={styles.depth}>
        <b>{section.depth}</b> {depths[section.depth]}
      </p>
      <h2>{section.title}</h2>
      {section.paragraphs.map((paragraph, i) => (
        <p className={styles.paragraph} key={i}>
          {paragraph}
        </p>
      ))}
      {section.formula && <Equation formula={section.formula} math={section.math} />}
      {section.table && (
        <div
          className={styles.tableWrap}
          // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Let keyboard users scroll wide data tables.
          tabIndex={0}
          role="region"
          aria-label={section.title + "数据表"}
        >
          <table>
            <thead>
              <tr>
                {section.table.headings.map((heading, i) => (
                  <th key={i} scope="col">
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {section.table.rows.map((row, i) => (
                <tr key={i}>
                  {row.map((cell, j) =>
                    j === 0 ? (
                      <th key={j} scope="row">
                        {cell}
                      </th>
                    ) : (
                      <td key={j}>{cell}</td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {section.code && <CodeBlock {...section.code} />}
    </section>
  );
}

function Lab({ lab }: { lab: NonNullable<Lesson["lab"]> }) {
  return (
    <section id="lab" className={styles.section}>
      <h2>上机实验</h2>
      <div className={styles.labHeading}>
        <code>{lab.file}</code>
        <a href={sitePath("/infra-labs/" + lab.file)} download={lab.file}>
          下载源码 <span aria-hidden="true">↓</span>
        </a>
      </div>
      <dl className={styles.labInfo}>
        <dt>运行环境</dt>
        <dd>{lab.environment}</dd>
      </dl>
      <CodeBlock language="shell" source={lab.command} label="终端命令" />
      <LabSource key={lab.file} file={lab.file} />
      <dl className={styles.labInfo}>
        <dt>正确性检查</dt>
        <dd>{lab.check}</dd>
        <dt>性能测量</dt>
        <dd>{lab.benchmark}</dd>
        <dt>验证记录</dt>
        <dd>{lab.status}</dd>
      </dl>
    </section>
  );
}

function References({ lesson }: { lesson: Lesson }) {
  const chapterTerms = terms
    .map((term) => ({ ...term, anchor: termAnchor(term.id) }))
    .filter((term) => term.lesson === lesson.id);
  const chapterPapers = papers.filter(
    (paper) => paper.lesson === lesson.id || lesson.papers?.includes(paper.id),
  );
  const successors = catalog.filter((entry) => entry.prerequisites.includes(lesson.id));
  return (
    <section id="references" className={styles.section}>
      <h2>参考与延伸</h2>
      <h3 className={styles.label}>原始资料</h3>
      <ol className={styles.references}>
        {lesson.references.map((reference) => (
          <li key={reference.url}>
            <a href={reference.url}>
              {reference.title} <span aria-hidden="true">↗</span>
            </a>
          </li>
        ))}
      </ol>
      {chapterPapers.length > 0 && (
        <>
          <h3 className={styles.label}>相关论文导读</h3>
          <ul className={styles.linkList}>
            {chapterPapers.map((paper) => (
              <li key={paper.id}>
                <a href={sitePath("/infra/research/#paper-" + paper.id)}>
                  {paper.name}
                </a>
              </li>
            ))}
          </ul>
        </>
      )}
      {chapterTerms.length > 0 && (
        <>
          <h3 className={styles.label}>本课术语</h3>
          <ul className={styles.linkList}>
            {chapterTerms.map((term) => (
              <li key={term.anchor}>
                <a href={sitePath("/infra/atlas/#" + term.anchor)}>
                  {term.zh} · {term.en}
                </a>
              </li>
            ))}
          </ul>
        </>
      )}
      <h3 className={styles.label}>个人学习笔记</h3>
      <ul className={styles.linkList}>
        {(lesson.notes?.length
          ? lesson.notes
          : [{ title: "浏览学习笔记", anchor: "archive-title" }]
        ).map((note) => (
          <li key={note.anchor}>
            <a href={sitePath("/study/#" + note.anchor)}>{note.title}</a>
          </li>
        ))}
      </ul>
      {successors.length > 0 && (
        <>
          <h3 className={styles.label}>用到本课的后续课程</h3>
          <LessonLinks ids={successors.map((item) => item.id)} />
        </>
      )}
    </section>
  );
}

function Review({ lesson }: { lesson: Lesson }) {
  const quality = lesson.quality;
  return (
    <details className={styles.review}>
      <summary>
        编校与验证记录{" "}
        <span>
          v{lesson.version} · <time dateTime={lesson.updated}>{lesson.updated}</time>
        </span>
      </summary>
      <dl>
        <dt>教材原理复核</dt>
        <dd>
          <time dateTime={technicalReviewDate}>{technicalReviewDate}</time> ·{" "}
          <a href="#technical-check">查看本课核验</a>
        </dd>
        <dt>内容审阅</dt>
        <dd>{quality.reviewed ? "已审阅" : "待独立审阅"}</dd>
        <dt>资料来源</dt>
        <dd>{quality.sources ? "已核对来源" : "待核对"}</dd>
        <dt>代码验证</dt>
        <dd>
          {quality.code ? "已运行检查" : lesson.lab ? "待运行检查" : "无独立实验文件"}
        </dd>
        <dt>性能数据</dt>
        <dd>
          {quality.benchmark
            ? "已完成实测"
            : courseEvidence.get(lesson.id)?.link.startsWith("/infra/benchmarks/")
              ? "配套实机对照见本页原理核验"
              : "本课暂无公开性能数据"}
        </dd>
      </dl>
    </details>
  );
}

export default async function CoursePage({ params }: Params) {
  const { id } = await params;
  const index = lessons.findIndex((item) => item.id === id);
  if (index < 0) notFound();
  const lesson = lessons[index];
  const reading = chaptersForLesson(id);
  const review = reviews[id];
  const evidence = courseEvidence.get(id);
  const trace = courseTraces[id];
  const volume = volumeFor(id, lesson.module);
  const pathIndex = researchPath.indexOf(id);
  const nextCore = pathIndex >= 0 ? researchPath[pathIndex + 1] : undefined;
  const moduleInfo = modules.find((item) => item.id === lesson.module)!;
  const paths = learningPaths.filter((path) => path.courses.includes(id));
  const prev = lessons[index - 1];
  const next = lessons[index + 1];
  return (
    <main id="main-content" className={styles.reader}>
      <nav aria-label="课程位置" className={styles.crumbs}>
        <a href={sitePath("/infra/")}>教学中心</a>
        <span aria-hidden="true">/</span>
        <a href={sitePath("/infra/#curriculum")}>课程</a>
        <span aria-hidden="true">/</span>
        <span>
          模块 {moduleInfo.id} · {moduleInfo.name}
        </span>
      </nav>
      <div className={styles.columns}>
        <CourseTree lesson={lesson} />
        <ChapterContents lesson={lesson} />
        <article className={styles.article}>
          <header className={styles.chapterHeader}>
            <p className={styles.english} lang="en">
              {lesson.english}
            </p>
            <h1>{review.standardTitle}</h1>
            {review.standardTitle !== lesson.title && (
              <p className={styles.chapterQuestion}>{lesson.title}</p>
            )}
            <div className={styles.conceptLinks}>
              {review.concepts.map((term) => (
                <a
                  key={term}
                  href={
                    sitePath("/infra/textbook/") +
                    "?q=" +
                    encodeURIComponent(term) +
                    "#knowledge-index"
                  }
                >
                  {term}
                </a>
              ))}
            </div>
            <p className={styles.lead}>{lesson.summary}</p>
            {reading.length > 0 && (
              <p className={styles.bookPrelude}>
                <span>先读教材</span>
                <a href={sitePath(reading[0].path)}>{reading[0].chapter.title} →</a>
              </p>
            )}
            <div className={styles.meta}>
              <strong>{lesson.level}</strong>
              <span>约 {lesson.minutes} 分钟</span>
              <span>
                更新于 <time dateTime={lesson.updated}>{lesson.updated}</time>
              </span>
            </div>
          </header>
          <section id="goals" className={styles.goals}>
            <h2>学习目标</h2>
            <ul>
              {lesson.goals.map((goal) => (
                <li key={goal}>{goal}</li>
              ))}
            </ul>
            {lesson.prerequisites.length > 0 && (
              <div className={styles.prerequisites}>
                <h3>先修课程</h3>
                <LessonLinks ids={lesson.prerequisites} />
              </div>
            )}
            {!lesson.prerequisites.length && (
              <p className={styles.entryCourse}>本课可以直接开始，无需先修课程。</p>
            )}
          </section>
          {lesson.sections.map((section, i) => (
            <LessonSection section={section} index={i} key={section.title} />
          ))}
          <Mentor text={lesson.mentor} />
          {activities.some((a) => a.lesson === lesson.id) && (
            <section className={styles.section} id="simulator">
              <h2>交互实验</h2>
              <LessonSimulator
                options={activities
                  .filter((a) => a.lesson === lesson.id)
                  .sort(
                    (a, b) =>
                      Number(b.id === lesson.simulator) -
                      Number(a.id === lesson.simulator),
                  )
                  .map(({ id, family, title, path }) => ({ id, family, title, path }))}
              />
            </section>
          )}
          {lesson.lab && <Lab lab={lesson.lab} />}
          <section id="exercise" className={styles.section}>
            <h2>课后自测</h2>
            <p className={styles.paragraph}>{lesson.exercise.question}</p>
            <details className={styles.answer}>
              <summary>查看参考答案</summary>
              <p>{lesson.exercise.answer}</p>
            </details>
          </section>
          <section id="technical-check" className={styles.section}>
            <h2>原理核验与边界</h2>
            <p className={styles.paragraph}>{review.check}</p>
            <p className={styles.paragraph}>
              <strong>适用条件</strong> {review.boundary}
            </p>
            <a className={styles.sourceLink} href={review.source}>
              对照原始资料 ↗
            </a>
            {evidence && (
              <>
                <h3>在实机上检验</h3>
                <p className={styles.paragraph}>{evidence.observation}</p>
                <a className={styles.sourceLink} href={sitePath(evidence.link)}>
                  {evidence.label} →
                </a>
              </>
            )}
            {trace && (
              <p className={styles.paragraph}>
                <a
                  className={styles.sourceLink}
                  href={sitePath("/infra/source/#" + trace[0])}
                >
                  逐行阅读 {trace[1]} →
                </a>
              </p>
            )}
            {["pointers", "cpu-locality"].includes(id) && (
              <>
                <h3>编译一个带借用视图的 C++17 矩阵</h3>
                <p className={styles.paragraph}>
                  移动唯一所有者后，原地址仍由新所有者管理。通过转置视图写入
                  41，再从底层存储读取同一元素。程序最后用交替写入的地址计算模型中的缓存行所有权转移次数。
                </p>
                <a
                  className={styles.sourceLink}
                  href={sitePath("/infra-textbook/storage.cpp")}
                  download
                >
                  下载 storage.cpp
                </a>
                <pre>
                  <code>{"c++ -std=c++17 -O2 storage.cpp -o storage\n./storage"}</code>
                </pre>
                <p>
                  预期零号起算的元素位置为 5。假设行长 64
                  字节、首地址对齐、两个核心严格交替写入，在该模型中，间距 8 和 64
                  字节分别产生 15 次与 0 次所有权变更。
                </p>
              </>
            )}
          </section>
          <References lesson={lesson} />
          <nav className={styles.routeGuide} aria-label="系统教材导航">
            <h2>回到教材主线</h2>
            <p>本专题用到的系统教材章节</p>
            <ChapterList entries={reading} />
            <p>
              <a href={sitePath("/infra/textbook/#volume-" + volume.id)}>
                {volume.title}
              </a>
              {pathIndex >= 0 && (
                <>
                  {" "}
                  · 科研主线第 {pathIndex + 1}/{researchPath.length} 课
                </>
              )}
            </p>
            {nextCore && (
              <p>
                <a href={sitePath(lessonPath(nextCore))}>
                  下一章 · {reviews[nextCore].standardTitle}
                </a>
              </p>
            )}
            {[
              "moe-routing",
              "parallel-folding",
              "expert-placement",
              "megatron-dispatch",
              "gradient-accumulation",
            ].includes(id) && (
              <p>
                <a href={sitePath("/infra/textbook/moe-step/")}>
                  把原理用于一次两进程 MoE 训练更新 →
                </a>
              </p>
            )}
          </nav>
          {paths.length > 0 && (
            <nav className={styles.routeGuide} aria-label="所在学习路线">
              <h2>沿学习路线继续</h2>
              {paths.map((path) => {
                const step = path.courses.indexOf(id);
                const following = catalog.find(
                  (item) => item.id === path.courses[step + 1],
                );
                return (
                  <p key={path.id}>
                    <a href={sitePath("/infra/#path-" + path.id)}>{path.name}</a> · 第{" "}
                    {step + 1}/{path.courses.length} 课
                    {following && (
                      <>
                        {" "}
                        ·{" "}
                        <a href={sitePath(lessonPath(following.id))}>
                          接着读《{following.title}》
                        </a>
                      </>
                    )}
                  </p>
                );
              })}
            </nav>
          )}
          <Review lesson={lesson} />
          <CourseProgress id={lesson.id} />
          <nav className={styles.pager} aria-label="相邻课程">
            {prev && (
              <a href={sitePath(lessonPath(prev.id))}>
                <small>← 上一课</small>
                <strong>{prev.title}</strong>
              </a>
            )}
            {next ? (
              <a className={styles.next} href={sitePath(lessonPath(next.id))}>
                <small>下一课 →</small>
                <strong>{next.title}</strong>
              </a>
            ) : (
              <a className={styles.next} href={sitePath("/infra/#curriculum")}>
                <small>返回路线 →</small>
                <strong>完整课程目录</strong>
              </a>
            )}
          </nav>
        </article>
      </div>
    </main>
  );
}
