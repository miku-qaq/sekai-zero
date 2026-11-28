"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { studyCategories, studyNotes, type StudyCategoryId } from "@/content/study";
import { sitePath } from "@/lib/site-path";
import { ResearchPrompt } from "./research-prompt";
import styles from "../study/study.module.css";

type FilterId = "all" | StudyCategoryId;
const systemNotes = studyNotes.filter((note) => note.category === "systems");

/** Client-side discovery only; the notes themselves remain static and indexable. */
export function StudyNotebook() {
  const [filter, setFilter] = useState<FilterId>("all");
  const [query, setQuery] = useState("");
  const [targetNoteId, setTargetNoteId] = useState<string | null>(null);
  const [copiedNoteId, setCopiedNoteId] = useState<string | null>(null);
  const [copyStatus, setCopyStatus] = useState("");
  const targetScrollBehavior = useRef<ScrollBehavior>("auto");

  const visibleNotes = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase("zh-CN");

    return studyNotes.filter((note) => {
      const matchesFilter = filter === "all" || note.category === filter;
      const searchable = [
        note.title,
        note.summary,
        ...note.tags,
        ...note.sections.flatMap((section) => [
          section.heading,
          ...(section.paragraphs ?? []),
          ...(section.points ?? []),
        ]),
      ]
        .join(" ")
        .toLocaleLowerCase("zh-CN");

      return (
        matchesFilter && (!normalizedQuery || searchable.includes(normalizedQuery))
      );
    });
  }, [filter, query]);

  useEffect(() => {
    function syncHashTarget(behavior: ScrollBehavior) {
      let id = "";
      try {
        id = decodeURIComponent(window.location.hash.slice(1));
      } catch {
        return;
      }

      if (!studyNotes.some((note) => note.id === id)) return;

      // A shared URL must reveal its note even if a previous local filter hid it.
      setFilter("all");
      setQuery("");
      targetScrollBehavior.current = behavior;
      setTargetNoteId(id);
    }

    const handleHashChange = () => syncHashTarget("smooth");
    syncHashTarget("auto");
    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, []);

  useEffect(() => {
    if (!targetNoteId) return;

    const target = document.getElementById(targetNoteId);
    if (!(target instanceof HTMLDetailsElement)) return;

    target.open = true;
    const frame = window.requestAnimationFrame(() => {
      const reduceMotion =
        document.documentElement.dataset.motion === "off" ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      target.scrollIntoView({
        behavior: reduceMotion ? "auto" : targetScrollBehavior.current,
        block: "start",
      });
    });
    const highlightTimer = window.setTimeout(() => {
      setTargetNoteId((current) => (current === targetNoteId ? null : current));
    }, 2400);

    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(highlightTimer);
    };
  }, [targetNoteId, visibleNotes]);

  async function copyNoteLink(noteId: string) {
    const url = new URL(window.location.href);
    url.hash = noteId;

    try {
      await navigator.clipboard.writeText(url.href);
      setCopiedNoteId(noteId);
      setCopyStatus("本篇笔记链接已复制。");
    } catch {
      setCopiedNoteId(null);
      setCopyStatus("浏览器没有允许自动复制，请从地址栏复制当前链接。");
    }
  }

  function openTopic(noteId: string) {
    setFilter("all");
    setQuery("");
    targetScrollBehavior.current = "smooth";
    setTargetNoteId(noteId);
    // Reopening the same anchor must also work when its URL has not changed.
    const target = document.getElementById(noteId);
    if (target instanceof HTMLDetailsElement) target.open = true;
  }

  function returnTo(target: HTMLElement) {
    const reduceMotion =
      document.documentElement.dataset.motion === "off" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.focus({ preventScroll: true });
    target.scrollIntoView({
      behavior: reduceMotion ? "auto" : "smooth",
      block: "start",
    });
  }

  function closeNote(noteId: string) {
    const note = document.getElementById(noteId);
    if (!(note instanceof HTMLDetailsElement)) return;
    setTargetNoteId(null);
    note.open = false;
    const summary = note.querySelector("summary");
    if (summary) returnTo(summary);
  }

  function openSection(noteId: string, index: number) {
    const heading = document.getElementById(`${noteId}-section-${index + 1}`);
    if (heading) returnTo(heading);
  }

  return (
    <>
      <form
        className={styles.toolbar}
        role="search"
        onSubmit={(event) => event.preventDefault()}
      >
        <label className={styles.search}>
          <span className={styles.magnifier} aria-hidden="true" />
          <span className="sr-only">搜索计算机学习笔记</span>
          <input
            id="note-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索标题、概念或标签"
          />
        </label>
        <div className={styles.filters} role="group" aria-label="筛选学习笔记">
          {studyCategories.map((category) => (
            <button
              type="button"
              key={category.id}
              aria-pressed={filter === category.id}
              onClick={() => setFilter(category.id)}
            >
              {category.label}
            </button>
          ))}
        </div>
      </form>

      <div hidden={filter !== "all" || Boolean(query.trim())}>
        <div className={styles.discovery}>
          <details className={styles.topic}>
            <summary>
              <span id="system-topic-title">大模型分布式训练系统</span>
              <small>{systemNotes.length} 个主题</small>
            </summary>
            <nav aria-labelledby="system-topic-title">
              <ol className={styles.topicLinks}>
                {systemNotes.map((note, index) => (
                  <li key={note.id}>
                    <a
                      href={sitePath(`/study/#${note.id}`)}
                      onClick={() => openTopic(note.id)}
                    >
                      <span>{String(index + 1).padStart(2, "0")}</span>
                      <strong>{note.title}</strong>
                    </a>
                  </li>
                ))}
              </ol>
            </nav>
          </details>
          <a href="#research-prompt-title" className={styles.drawLink}>
            去抽研究问题 <span aria-hidden="true">↓</span>
          </a>
        </div>
      </div>

      <div className={styles.resultLine}>
        <span role="status" aria-live="polite" aria-atomic="true">
          共 {visibleNotes.length} 篇笔记
        </span>
        <span>点击标题展开完整笔记</span>
      </div>

      {visibleNotes.length > 0 ? (
        <div className={styles.noteList}>
          {visibleNotes.map((note) => (
            <details
              className={styles.note}
              id={note.id}
              data-current={note.current || undefined}
              data-targeted={targetNoteId === note.id || undefined}
              key={note.id}
            >
              <summary>
                <div className={styles.noteIndex}>
                  <span>{note.chapter}</span>
                  <time dateTime={note.updatedAt.replaceAll(".", "-")}>
                    {note.updatedAt}
                  </time>
                </div>
                <div className={styles.noteIntro}>
                  <div className={styles.noteMeta}>
                    {note.current ? (
                      <span className={styles.currentBadge}>CURRENTLY LEARNING</span>
                    ) : null}
                    <span>{note.level}</span>
                    <span>{note.readingTime}</span>
                  </div>
                  <h3>{note.title}</h3>
                  <p>{note.summary}</p>
                  <ul aria-label={`${note.title} 标签`}>
                    {note.tags.map((tag) => (
                      <li key={tag}>#{tag}</li>
                    ))}
                  </ul>
                </div>
                <span className={styles.expandIcon} aria-hidden="true">
                  ＋
                </span>
              </summary>

              <div
                className={styles.noteBody}
                data-outline={
                  (!note.recall.length && !note.sources.length) || undefined
                }
              >
                <div className={styles.noteActions}>
                  <button type="button" onClick={() => copyNoteLink(note.id)}>
                    {copiedNoteId === note.id ? "链接已复制" : "复制本篇链接"}
                    <span aria-hidden="true">⌁</span>
                  </button>
                  <a href={sitePath("/study/#archive-title")}>回到笔记索引</a>
                </div>
                {note.sections.length > 2 ? (
                  <nav
                    className={styles.sectionNav}
                    aria-label={`${note.title} 篇内目录`}
                  >
                    <span>本篇目录</span>
                    <div>
                      {note.sections.map((section, index) => (
                        <button
                          type="button"
                          key={section.heading}
                          onClick={() => openSection(note.id, index)}
                        >
                          {section.heading}
                        </button>
                      ))}
                    </div>
                  </nav>
                ) : null}
                <div className={styles.noteSections}>
                  {note.sections.map((section, index) => (
                    <section key={section.heading}>
                      <h4 id={`${note.id}-section-${index + 1}`} tabIndex={-1}>
                        {section.heading}
                      </h4>
                      {section.paragraphs?.map((paragraph) => (
                        <p key={paragraph}>{paragraph}</p>
                      ))}
                      {section.points ? (
                        <ul>
                          {section.points.map((point) => (
                            <li key={point}>{point}</li>
                          ))}
                        </ul>
                      ) : null}
                      {section.code ? (
                        <div className={styles.codeBlock}>
                          <span>{section.codeLabel ?? "CODE"}</span>
                          <pre>
                            <code>{section.code}</code>
                          </pre>
                        </div>
                      ) : null}
                    </section>
                  ))}
                </div>

                {note.recall.length > 0 ? (
                  <aside className={styles.recall} aria-label="主动回忆问题">
                    <span>RECALL CHECK</span>
                    <h4>先别往下查，试着回答。</h4>
                    <ol>
                      {note.recall.map((question) => (
                        <li key={question}>{question}</li>
                      ))}
                    </ol>
                  </aside>
                ) : null}

                {note.sources.length > 0 ? (
                  <div className={styles.sources}>
                    <span>SOURCE CHECK</span>
                    <h4>继续向一手资料确认。</h4>
                    <ul>
                      {note.sources.map((source) => (
                        <li key={source.href}>
                          <a href={source.href} target="_blank" rel="noreferrer">
                            <span>{source.publisher}</span>
                            <strong>
                              {source.label}
                              <span className="sr-only">（将在新标签页打开）</span>
                            </strong>
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                <nav className={styles.noteEnd} aria-label={`${note.title} 阅读导航`}>
                  <button type="button" onClick={() => closeNote(note.id)}>
                    收起本篇
                  </button>
                  <a href={sitePath("/study/#archive-title")}>回到目录</a>
                </nav>
              </div>
            </details>
          ))}
        </div>
      ) : (
        <div className={styles.empty}>
          <span>NO MATCHING NOTE</span>
          <h3>没有找到匹配的笔记。</h3>
          <p>换一个关键词，或者清除筛选继续浏览。</p>
          <button
            type="button"
            onClick={() => {
              setFilter("all");
              setQuery("");
            }}
          >
            清除筛选
          </button>
        </div>
      )}
      <div hidden={filter !== "all" || Boolean(query.trim())}>
        <ResearchPrompt onOpen={openTopic} />
      </div>
      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {copyStatus}
      </p>
    </>
  );
}
