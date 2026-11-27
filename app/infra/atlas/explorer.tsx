"use client";

import { useRef, useState } from "react";
import styles from "../resources.module.css";

interface LessonNode {
  id: string;
  title: string;
  english: string;
  moduleName: string;
  href: string;
  summary: string;
  prerequisites: string[];
}

function Branch({
  label,
  nodes,
  empty,
  onSelect,
}: {
  label: string;
  nodes: LessonNode[];
  empty: string;
  onSelect: (id: string) => void;
}) {
  return (
    <div className={styles.branch}>
      <h3>{label}</h3>
      {nodes.length > 0 ? (
        <ul>
          {nodes.map((node) => (
            <li key={node.id}>
              <button type="button" onClick={() => onSelect(node.id)}>
                <span>{node.moduleName}</span>
                <strong>{node.title}</strong>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.branchEmpty}>{empty}</p>
      )}
    </div>
  );
}

export function Explorer({ nodes }: { nodes: LessonNode[] }) {
  const [id, setId] = useState(
    nodes.find((node) => node.id === "gemm")?.id ?? nodes[0]?.id,
  );
  const heading = useRef<HTMLHeadingElement>(null);
  const current = nodes.find((node) => node.id === id);
  if (!current) return <p>还没有已发布的课程节点。</p>;

  const upstream = nodes.filter((node) => current.prerequisites.includes(node.id));
  const downstream = nodes.filter((node) => node.prerequisites.includes(current.id));
  function follow(id: string) {
    setId(id);
    heading.current?.focus({ preventScroll: true });
  }

  return (
    <div className={styles.explorer}>
      <div className={styles.explorerControls}>
        <label htmlFor="graph-lesson">选择当前课程</label>
        <select
          id="graph-lesson"
          value={current.id}
          onChange={(event) => setId(event.target.value)}
        >
          {Array.from(new Set(nodes.map((node) => node.moduleName))).map((name) => (
            <optgroup key={name} label={name}>
              {nodes
                .filter((node) => node.moduleName === name)
                .map((node) => (
                  <option key={node.id} value={node.id}>
                    {node.title}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
      </div>
      <div className={styles.graph}>
        <Branch
          label="先学这些课"
          nodes={upstream}
          empty="这节课可以作为学习起点。"
          onSelect={follow}
        />
        <span className={styles.edge} aria-hidden="true" />
        <div className={styles.selectedNode}>
          <span>{current.moduleName}</span>
          <h3 ref={heading} tabIndex={-1} aria-live="polite">
            {current.title}
          </h3>
          <small lang="en">{current.english}</small>
          <p>{current.summary}</p>
          <a className={styles.primaryLink} href={current.href}>
            阅读这节课 <span aria-hidden="true">→</span>
          </a>
        </div>
        <span className={styles.edge} aria-hidden="true" />
        <Branch
          label="接着可以学"
          nodes={downstream}
          empty="当前课程目录中还没有直接依赖这一课的章节。"
          onSelect={follow}
        />
      </div>
    </div>
  );
}
