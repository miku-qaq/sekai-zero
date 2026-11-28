import { storageSections } from "./storage-sections.ts";
import { reviews } from "./reviews.ts";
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
import { numericsCourse } from "./numerics-course.ts";
import { inferenceCourse } from "./inference-course.ts";
import { trainingWorkshop } from "./training-workshop.ts";
import { systemsWorkshop } from "./systems-workshop.ts";
import { modelWorkbench } from "./model-workbench.ts";
import { servingParallel } from "./serving-parallel.ts";
import { kernelStudio } from "./kernel-studio.ts";
import { distributedStudio } from "./distributed-studio.ts";
import { servingStudio } from "./serving-studio.ts";
import { measurementContracts } from "./measurement-contracts.ts";
import { rowSoftmax } from "./row-softmax.ts";
const courseList = [
  rowSoftmax,
  measurementContracts,
  ...numericsCourse,
  ...inferenceCourse,
  ...trainingWorkshop,
  ...systemsWorkshop,
  ...modelWorkbench,
  ...servingParallel,
  ...kernelStudio,
  ...distributedStudio,
  ...servingStudio,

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
export const lessons = [...ordered.values()].map((lesson) => {
  const review = reviews[lesson.id];
  if (!review) throw new Error("Missing technical review for " + lesson.id);
  const extraSections = [
    ...(review.extension ?? []),
    ...(storageSections[lesson.id] ?? []),
  ];
  return extraSections.length
    ? { ...lesson, sections: [...lesson.sections, ...extraSections] }
    : lesson;
});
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
  ...[
    ["系统教材与知识点索引", "训练科研主线 先修 课程分册", "/infra/textbook/"],
    [
      "两进程 MoE 训练步",
      "实跑专家并行 可变长 all-to-all 梯度 门控 Gloo",
      "/infra/textbook/moe-step/",
    ],
    ["工业源码阅读器", "Megatron NCCL PyTorch CUTLASS 调用链", "/infra/source/"],
    ["真实硬件 Benchmark", "原始测量 GPU 通信 复现实验", "/infra/benchmarks/"],
    ["分级编程与技术考试", "Python 编程 练习 训练系统 试卷", "/infra/practice/"],
  ].map(([title, context, path]) => ({ kind: "工具", title, context, path })),
  ...lessons.map((c) => ({
    kind: "课程",
    title: c.title,
    context: [
      c.id,
      c.english,
      reviews[c.id].standardTitle,
      ...reviews[c.id].concepts,
      c.summary,
      modules.find((m) => m.id === c.module)?.name,
      ...c.goals,
      ...c.sections.map((s) => s.title),
      ...c.references.map((s) => s.title),
    ].join(" · "),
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
      path: lessonPath(l.id) + (l.file ? "#lab" : "#simulator"),
    })),
  ...research.map((r) => ({
    kind: "科研问题",
    title: r.title,
    context: r.hypothesis,
    path: "/infra/research/#" + r.id,
  })),
];
