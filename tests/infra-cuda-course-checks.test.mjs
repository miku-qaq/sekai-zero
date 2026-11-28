import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { lessons } from "../content/infra/catalog.ts";
import { courseEvidence } from "../content/infra/course-evidence.ts";

test("CUDA correctness badges link to the exact executed source and passing cases", async () => {
  const path = "/infra-textbook/cuda-checks.json";
  const publicDir = new URL("../public/", import.meta.url);
  const raw = await readFile(new URL(path.slice(1), publicDir), "utf8");
  const record = JSON.parse(raw);
  const counts = {
    "cuda-model": 5,
    reduce: 20,
    gemm: 6,
    "memory-access": 6,
    streams: 2,
  };
  assert.deepEqual(
    record.checks.map((check) => check.course).sort(),
    Object.keys(counts).sort(),
  );
  assert.equal(record.environment.arch, "sm_61");
  assert.ok(!/(?:\/Users\/|\/home\/|\/tmp\/|GPU-[0-9a-f-]{12,})/i.test(raw));
  for (const check of record.checks) {
    const lesson = lessons.find((lesson) => lesson.id === check.course);
    assert.equal(lesson.quality.code, true);
    assert.equal(lesson.quality.benchmark, false);
    assert.equal(courseEvidence.get(lesson.id).link, path);
    assert.equal(check.source, "/infra-labs/" + lesson.lab.file);
    assert.equal(check.exit_code, 0);
    const source = await readFile(new URL(check.source.slice(1), publicDir));
    assert.equal(
      createHash("sha256").update(source).digest("hex"),
      check.source_sha256,
    );
    assert.ok(check.compile.includes(lesson.lab.file));
    assert.equal(check.pass_prefixes.length, counts[lesson.id]);
    assert.equal(new Set(check.pass_prefixes).size, counts[lesson.id]);
    assert.ok(check.pass_prefixes.every((line) => line.startsWith("PASS ")));
  }
});
