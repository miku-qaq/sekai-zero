import { cudaWalkPath, cudaWalkTitle } from "./cuda-walk.ts";
import { systemsBook } from "./systems.ts";
import { gpuBooks } from "./gpu.ts";
import { distributedBooks } from "./distributed.ts";
import { moeBooks } from "./moe.ts";
import { tritonBook, compilerBook } from "./languages.ts";
import { methodsBook } from "./methods.ts";
import { servingBook } from "./serving.ts";
import { operatorProject } from "./project-operators.ts";
import { trainingProject } from "./project-training.ts";
import { expertProject } from "./project-experts.ts";
import type { Book } from "./types.ts";

const sequence = [
  "systems",
  "gpu",
  "cuda",
  "performance",
  "pytorch",
  "network",
  "training",
  "moe",
  "megatron",
  "triton",
  "compiler",
  "research",
  "serving",
];
export const books: Book[] = [
  systemsBook,
  ...gpuBooks,
  ...distributedBooks,
  ...moeBooks,
  tritonBook,
  compilerBook,
  methodsBook,
  servingBook,
].sort((a, b) => sequence.indexOf(a.id) - sequence.indexOf(b.id));
export const projects = [operatorProject, trainingProject, expertProject];
export const bookPath = (book: string) => "/infra/books/" + book + "/";
export const chapterPath = (book: string, chapter: string) =>
  bookPath(book) + chapter + "/";
export const projectPath = (id: string) => "/infra/projects/" + id + "/";
export const chapters = books.flatMap((book) =>
  book.parts.flatMap((part, partIndex) =>
    part.chapters.map((chapter, index) => ({
      book,
      part,
      partIndex,
      index,
      chapter,
      key: book.id + "/" + chapter.id,
      path: chapterPath(book.id, chapter.id),
    })),
  ),
);
export type ChapterEntry = (typeof chapters)[number];
export const chaptersByKey = new Map(chapters.map((entry) => [entry.key, entry]));
export function chaptersForLesson(id: string) {
  return chapters.filter((e) => e.chapter.lessons.includes(id));
}
export const manuscriptSearch = [
  {
    kind: "实作路线",
    title: cudaWalkTitle,
    context: "CUDA 入门 从零 kernel 向量加 共享内存 GEMM 矩阵乘 工程 判题",
    path: cudaWalkPath,
  },
  ...books.map((b) => ({
    kind: "教材",
    title: b.title,
    context: b.intro,
    path: bookPath(b.id),
  })),
  ...chapters.map(({ book, chapter, path }) => ({
    kind: "章节",
    title: chapter.title,
    context: [
      book.title,
      ...chapter.concepts,
      ...chapter.sections.map((s) => s.title),
    ].join(" · "),
    path,
  })),
  ...projects.map((p) => ({
    kind: "工程",
    title: p.title,
    context: p.goal,
    path: projectPath(p.id),
  })),
];
