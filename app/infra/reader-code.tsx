"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { sitePath } from "@/lib/site-path";
import styles from "./reader.module.css";

const keywords = new Set(
  (
    "alignas auto bool break case catch char class const constexpr continue def delete do double else " +
    "enum explicit extern false False float for from if import in inline int long namespace new None " +
    "nullptr or pass private public return self short signed sizeof size_t static struct template " +
    "throw true True try typedef typename unsigned using void while with __device__ __global__ " +
    "__host__ __shared__"
  ).split(" "),
);

function highlight(source: string, language: string) {
  const cpp = ["cpp", "cuda", "c", "c++"].includes(language);
  const comment = cpp ? String.raw`\/\/[^\n]*|\/\*[\s\S]*?\*\/` : String.raw`#[^\n]*`;
  const matcher = new RegExp(
    String.raw`("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|(${comment})|(#[a-zA-Z_]+)|\b(0x[\da-fA-F]+|\d+(?:\.\d+)?(?:[fFuUlL]*))\b|\b([A-Za-z_]\w*)\b`,
    "g",
  );
  const output: React.ReactNode[] = [];
  let start = 0;
  for (const match of source.matchAll(matcher)) {
    const at = match.index!;
    const token = match[0];
    let color: string | undefined;
    if (match[1]) color = styles.stringToken;
    else if (match[2]) color = styles.commentToken;
    else if (match[3] || keywords.has(token)) color = styles.keywordToken;
    else if (match[4]) color = styles.numberToken;
    else if (source[at + token.length] === "(") color = styles.callToken;
    if (!color) continue;
    if (at > start) output.push(source.slice(start, at));
    output.push(
      <span className={color} key={at}>
        {token}
      </span>,
    );
    start = at + token.length;
  }
  output.push(source.slice(start));
  return output;
}

export function CodeBlock({
  language,
  source,
  label,
}: {
  language: string;
  source: string;
  label?: string;
}) {
  const code = useRef<HTMLElement>(null);
  const [status, setStatus] = useState("");
  const tokens = useMemo(() => highlight(source, language), [source, language]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(source);
      setStatus("已复制");
    } catch {
      const selection = window.getSelection();
      if (selection && code.current) {
        const range = document.createRange();
        range.selectNodeContents(code.current);
        selection.removeAllRanges();
        selection.addRange(range);
        setStatus("已选中，请手动复制");
      } else setStatus("请选中代码并复制");
    }
  }
  return (
    <div className={styles.codeBlock}>
      <div className={styles.codeBar}>
        <span>{label ?? language.toUpperCase()}</span>
        <button type="button" onClick={copy}>
          复制代码
        </button>
      </div>
      <span role="status" className={status ? styles.copyStatus : "sr-only"}>
        {status}
      </span>
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Long source listings scroll with the arrow keys. */}
      <pre tabIndex={0} aria-label={label ?? language + " 代码"}>
        <code ref={code}>{tokens}</code>
      </pre>
    </div>
  );
}

export function LabSource({ file }: { file: string }) {
  const [source, setSource] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);

  async function load() {
    if (pending.current || source !== null) return;
    const controller = new AbortController();
    pending.current = controller;
    setFailed(false);
    try {
      const response = await fetch(sitePath("/infra-labs/" + file), {
        signal: controller.signal,
      });
      if (!response.ok || response.headers.get("content-type")?.includes("text/html")) {
        throw new Error("Source file unavailable");
      }
      const body = await response.text();
      if (!controller.signal.aborted) setSource(body);
    } catch {
      if (!controller.signal.aborted) setFailed(true);
    } finally {
      if (pending.current === controller) pending.current = null;
    }
  }
  const language = file.endsWith(".cu")
    ? "cuda"
    : file.endsWith(".py")
      ? "python"
      : "cpp";
  return (
    <details
      className={styles.sourceDetails}
      onToggle={(event) => {
        if (event.currentTarget.open && !failed) void load();
      }}
    >
      <summary>
        阅读完整源码 <code>{file}</code>
      </summary>
      {source !== null ? (
        <CodeBlock label={file} language={language} source={source} />
      ) : failed ? (
        <div role="status" className={styles.loadStatus}>
          源码暂时无法载入。{" "}
          <button type="button" onClick={load}>
            重新载入
          </button>
        </div>
      ) : (
        <p role="status" className={styles.loadStatus}>
          正在读取实验文件…
        </p>
      )}
    </details>
  );
}
