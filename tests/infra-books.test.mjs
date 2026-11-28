import assert from "node:assert/strict";
import test from "node:test";
import { readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import {
  books,
  chapters,
  chaptersByKey,
  chaptersForLesson,
  projects,
} from "../content/infra/books/library.ts";
import { lessons } from "../content/infra/catalog.ts";
import { readingMap } from "../content/infra/reading-map.ts";
import { simulations } from "../lib/infra-simulation.ts";
import { defaults } from "../lib/infra-simulation-model.ts";
import { predictionFor } from "../lib/infra-prediction.ts";

test("every textbook contains navigable original chapters with tasks, sources, ordered prerequisites and topic backlinks", () => {
  assert.equal(new Set(books.map((b) => b.id)).size, books.length);
  assert.equal(chaptersByKey.size, chapters.length);
  const lessonIds = new Set(lessons.map((l) => l.id));
  const done = new Set();
  for (const book of books) {
    assert.ok(
      projects.some((p) => p.id === book.project),
      book.id,
    );
    for (const part of book.parts) {
      assert.ok(part.chapters.length, part.title);
      for (const c of part.chapters) {
        const key = book.id + "/" + c.id;
        for (const prior of c.prerequisites ?? [])
          assert.ok(done.has(prior), key + " needs " + prior);
        for (const l of c.lessons) assert.ok(lessonIds.has(l), key + " links " + l);
        for (const v of [
          c.lead,
          c.summary,
          c.task,
          c.exercise.question,
          c.exercise.answer,
        ])
          assert.ok(v?.trim(), key);
        assert.ok(
          c.lessons.length &&
            c.concepts.length &&
            c.sections.length &&
            c.sources.length,
          key,
        );
        for (const s of c.sections) {
          assert.ok(s.title && s.paragraphs.length, key);
          for (const row of s.table?.rows ?? [])
            assert.equal(row.length, s.table.headings.length, key);
        }
        done.add(key);
      }
    }
  }
  for (const l of lessons) assert.ok(chaptersForLesson(l.id).length, l.id);
  for (const group of readingMap)
    for (const ref of group.entries)
      assert.ok(
        ref.courses.some((id) => chaptersForLesson(id).length),
        ref.topic,
      );
});

test("the downloadable project manifests cover the source tree and the ZIPs match each byte", () => {
  for (const p of projects) {
    const dir = new URL("../public/infra-projects/" + p.id + "/", import.meta.url);
    const files = readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile())
      .map((e) => e.name)
      .sort();
    assert.deepEqual([...p.files].sort(), files, p.id);
    for (const stage of p.stages) {
      for (const f of stage.files) assert.ok(p.files.includes(f), f);
      assert.ok(
        stage.command && stage.expect && stage.debug && stage.extension,
        stage.title,
      );
    }
  }
  execFileSync(process.platform === "win32" ? "python" : "python3", [
    "scripts/pack-textbook-projects.py",
    "--check",
  ]);
});

test("prediction feedback follows the selected model parameters and final observable", () => {
  const required = [
    "cuda-model",
    "interleaved-1f1b",
    "latency-throughput",
    "cache-hierarchy",
    "rail-congestion",
    "reduce",
    "parallelism",
    "contention",
    "cuda-graphs",
    "online-attention",
    "tree-allreduce",
    "all-gather",
    "reduce-scatter",
    "all-to-all",
    "hierarchical-overlap",
    "ring-attention",
    "device-mesh",
    "mfu-memory",
    "nucleus-sampling",
    "pointers",
    "gpu-architecture",
    "warp-scheduler",
    "memory-access",
    "shared-banks",
    "gemm",
    "tensor-core-tiles",
    "streams",
    "ring",
    "tensor-parallel",
    "pipeline",
    "fsdp-step",
    "activation-checkpoint",
    "moe",
    "grouped",
    "sparse-blocks",
    "register-occupancy",
    "dispatch-combine",
    "expert-overlap",
    "lru-cache",
    "warp-divergence",
    "critical-path",
  ];
  for (const id of required) {
    const s = simulations[id];
    const configurations = s.knobs.reduce(
      (cases, k) => cases.flatMap((c) => k.values.map((v) => ({ ...c, [k.key]: v }))),
      [{}],
    );
    for (const configuration of configurations) {
      const prediction = predictionFor(id, s.frames(configuration));
      assert.ok(
        prediction && Number.isFinite(prediction.value) && prediction.formula,
        id + JSON.stringify(configuration),
      );
    }
  }
  const access = simulations["memory-access"];
  for (const [stride, offset, expected] of [
    [1, 0, 4],
    [1, 1, 5],
    [2, 0, 8],
    [8, 0, 32],
  ])
    assert.equal(
      predictionFor(
        "memory-access",
        access.frames({ ...defaults(access), stride, offset }),
      ).value,
      expected,
    );
});
