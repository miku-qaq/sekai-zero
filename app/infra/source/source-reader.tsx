"use client";

import { useState, useSyncExternalStore } from "react";
import type { SourceStep, SourceTrail } from "@/content/infra/source-trails";
import { sitePath } from "@/lib/site-path";
import styles from "./source.module.css";

function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}
function getHash() {
  return window.location.hash.slice(1);
}
function getServerHash() {
  return "";
}
function stepId(trail: SourceTrail, index: number) {
  return trail.id + "-step-" + (index + 1);
}
function stepUrl(trail: SourceTrail, index: number) {
  return "#" + stepId(trail, index);
}

function AnnotatedCode({ trail, step }: { trail: SourceTrail; step: SourceStep }) {
  const [lineIndex, setLineIndex] = useState(0);
  const chosen = step.lines[lineIndex];
  const fileUrl =
    "https://github.com/" + trail.repo + "/blob/" + trail.commit + "/" + step.file;
  return (
    <>
      <div className={styles.file}>
        <code>{step.file}</code>
        <a href={fileUrl + "#L" + chosen.number}>上游 L{chosen.number} ↗</a>
      </div>
      <div className={styles.code} role="group" aria-label="选择源码行查看解读">
        {step.lines.map((line, index) => (
          <button
            type="button"
            key={line.number}
            className={styles.codeLine}
            aria-pressed={lineIndex === index}
            onClick={() => setLineIndex(index)}
          >
            <span className={styles.number}>L{line.number}</span>
            <code>{line.code}</code>
          </button>
        ))}
      </div>
      <p aria-live="polite" className={styles.annotation}>
        <strong>L{chosen.number} 解读</strong> {chosen.note}
      </p>
    </>
  );
}

export function SourceReader({
  trails,
  courseTitles,
}: {
  trails: SourceTrail[];
  courseTitles: Record<string, string>;
}) {
  const hash = useSyncExternalStore(subscribe, getHash, getServerHash);
  const active =
    trails.find(
      (t) => t.id === hash || t.steps.some((_, i) => stepId(t, i) === hash),
    ) ?? trails[0];
  return (
    <>
      <nav className={styles.tracks} aria-label="选择源码项目">
        {trails.map((t) => (
          <a
            key={t.id}
            href={"#" + t.id}
            aria-current={active.id === t.id ? "true" : undefined}
          >
            {t.title.split(" · ")[0]}
          </a>
        ))}
      </nav>
      {trails.map((t) => {
        const stepIndex = Math.max(
          0,
          t.steps.findIndex((_, i) => stepId(t, i) === hash),
        );
        const step = t.steps[stepIndex];
        return (
          <article
            key={t.id}
            id={t.id}
            hidden={active.id !== t.id}
            className={styles.trail}
          >
            <header className={styles.trailHead}>
              <h2>{t.title}</h2>
              <a href={"https://github.com/" + t.repo + "/tree/" + t.commit}>
                {t.repo} · {t.revision} · {t.commit.slice(0, 8)} ↗
              </a>
            </header>
            <p>{t.description}</p>
            <p className={styles.setup}>
              <strong>跟踪输入</strong>
              {t.setup}
            </p>
            <div className={styles.workspace}>
              <nav className={styles.steps} aria-label={t.title + "调用链"}>
                <h3>调用链</h3>
                <ol>
                  {t.steps.map((s, i) => (
                    <li key={s.name} id={stepId(t, i)}>
                      <a
                        href={stepUrl(t, i)}
                        aria-current={i === stepIndex ? "step" : undefined}
                      >
                        <span>{String(i + 1).padStart(2, "0")}</span>
                        {s.name}
                      </a>
                    </li>
                  ))}
                </ol>
              </nav>
              <section className={styles.detail} aria-label="当前调用步骤">
                <div className={styles.stepHeading}>
                  <span>
                    步骤 {stepIndex + 1} / {t.steps.length}
                  </span>
                  <h3>{step.name}</h3>
                </div>
                <AnnotatedCode key={t.id + "-" + stepIndex} trail={t} step={step} />
                <p>{step.explain}</p>
                <ol className={styles.flow} aria-label="本步数据流">
                  {step.flow.map((v, i) => (
                    <li key={i}>
                      <span>{["输入状态", "当前操作", "输出状态"][i]}</span>
                      {v}
                    </li>
                  ))}
                </ol>
                <p className={styles.edge}>
                  <strong>适用条件</strong> {step.edge}
                </p>
                <nav aria-label="切换调用步骤" className={styles.controls}>
                  {stepIndex > 0 && <a href={stepUrl(t, stepIndex - 1)}>← 上一步</a>}
                  {stepIndex < t.steps.length - 1 && (
                    <a href={stepUrl(t, stepIndex + 1)}>下一步 →</a>
                  )}
                </nav>
              </section>
            </div>
            <figure className={styles.trace}>
              <figcaption>算例全程</figcaption>
              <table>
                <thead>
                  <tr>
                    {t.trace.headings.map((h) => (
                      <th key={h} scope="col">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {t.trace.rows.map(([event, ...states]) => (
                    <tr key={event}>
                      <th scope="row">{event}</th>
                      {states.map((state, i) => (
                        <td key={i}>{state}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </figure>
            <details className={styles.quiz} key={t.id + "-check"}>
              <summary>走完这条链，再检验一次</summary>
              <p>{t.challenge}</p>
              <details>
                <summary>核对推导</summary>
                <p>{t.answer}</p>
              </details>
            </details>
            <nav aria-label="配套课程" className={styles.related}>
              <h3>配套课程</h3>
              <ul>
                {t.lessons.map((id) => (
                  <li key={id}>
                    <a href={sitePath("/infra/course/" + id + "/")}>
                      {courseTitles[id]}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
            <footer className={styles.footer}>
              <span>摘录保留原始行号，省略的行可在上游查看。</span>
              <a href={sitePath("/infra-source/" + t.id + "-license.txt")}>
                版权与许可 · {t.license}
              </a>
            </footer>
          </article>
        );
      })}
    </>
  );
}
