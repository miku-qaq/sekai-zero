import { foundations } from "./foundations.ts";
import { operators } from "./operators.ts";
import { distributed } from "./distributed.ts";
import { modules } from "./modules.ts";
import { papers } from "./papers.ts";
import { termAnchor, terms } from "./terms.ts";
import { research } from "./research.ts";
import { trainingCases } from "./training-cases.ts";
import { bridges } from "./bridges.ts";
import type { Lesson } from "./types.ts";
import { accelerators } from "./accelerators.ts";
import { ncclSource } from "./nccl-source.ts";
import { autoParallel } from "./auto-parallel.ts";
const courseList = [
  ...foundations,
  ...operators,
  ...distributed,
  ...trainingCases,
  ...bridges,
  ...accelerators,
  ...ncclSource,
  ...autoParallel,
];
const byId = new Map(courseList.map((lesson) => [lesson.id, lesson]));
const ordered = new Map<string, Lesson>();
function addPrerequisitesFirst(lesson: Lesson, path: string[] = []) {
  if (ordered.has(lesson.id)) return;
  if (path.includes(lesson.id))
    throw new Error("课程先修关系形成环路 " + path.concat(lesson.id).join(" → "));
  for (const id of lesson.prerequisites) {
    const prerequisite = byId.get(id);
    if (!prerequisite) throw new Error("未知先修课程 " + id);
    addPrerequisitesFirst(prerequisite, [...path, lesson.id]);
  }
  ordered.set(lesson.id, lesson);
}
for (const lesson of courseList.sort((a, b) => a.module.localeCompare(b.module)))
  addPrerequisitesFirst(lesson);
export const lessons = [...ordered.values()];
export const catalog = lessons.map(
  ({
    id,
    title,
    english,
    summary,
    level,
    minutes,
    module,
    prerequisites,
    simulator,
    updated,
    lab,
  }) => ({
    id,
    title,
    english,
    summary,
    level,
    minutes,
    module,
    prerequisites,
    simulator,
    updated,
    file: lab?.file,
  }),
);
export type Entry = (typeof catalog)[number];
export const lessonPath = (id: string) => "/infra/course/" + id + "/";
export const results = [
  ...catalog.map((c) => ({
    kind: "课程",
    title: c.title,
    context: [c.english, c.summary, modules.find((m) => m.id === c.module)?.name].join(
      " · ",
    ),
    path: lessonPath(c.id),
  })),
  ...terms.map((t) => ({
    kind: "术语",
    title: t.en + " · " + t.zh,
    context: t.definition,
    path: "/infra/atlas/#" + termAnchor(t.id),
  })),
  ...papers.map((p) => ({
    kind: "论文",
    title: p.name,
    context: p.venue + " " + p.year + " · " + p.mechanism,
    path: "/infra/research/#paper-" + p.id,
  })),
  ...catalog
    .filter((l) => l.simulator || l.file)
    .map((l) => ({
      kind: "实验",
      title: l.title,
      context: [l.english, l.file].filter(Boolean).join(" · "),
      path: lessonPath(l.id) + (l.simulator ? "#simulator" : "#lab"),
    })),
  ...research.map((r) => ({
    kind: "科研问题",
    title: r.title,
    context: r.hypothesis,
    path: "/infra/research/#" + r.id,
  })),
];
