import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { chaptersByKey } from "../content/infra/books/library.ts";
import { cudaStops } from "../content/infra/books/cuda-walk.ts";
import { inspectThread, threadCases, tileSide } from "../lib/infra-gemm-thread.ts";

test("the workshop grades the most recent edit, preserves a submission and replays its GPU measurements", (t) => {
  const root = mkdtempSync(join(tmpdir(), "gemm-workshop-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const program = fileURLToPath(
    new URL("../public/infra-projects/operators/gemm-workshop.py", import.meta.url),
  );
  const run = (...args) =>
    spawnSync(process.platform === "win32" ? "python" : "python3", [program, ...args], {
      encoding: "utf8",
      env: { ...process.env, PYTHONUTF8: "1", PYTHONIOENCODING: "utf-8" },
    });
  const student = join(root, "my-gemm");
  const reference = join(root, "reference");
  assert.equal(run("start", student).status, 0);
  assert.match(run("cpu", student).stderr, /先填写 offsets/);
  assert.equal(run("start", reference, "--solution").status, 0);
  const correct = readFileSync(join(reference, "student.py"), "utf8");
  const wrong = correct.replace("q * n + col, row * n", "q * n + col, row * k");
  assert.notEqual(wrong, correct);
  const source = join(student, "student.py");
  const stamp = new Date(1700000000000);
  writeFileSync(source, wrong);
  utimesSync(source, stamp, stamp);
  assert.match(run("cpu", student).stderr, /expected \(5, 4, 2\)/);
  assert.notEqual(run("start", student, "--solution").status, 0);
  assert.equal(readFileSync(source, "utf8"), wrong);
  writeFileSync(source, correct);
  utimesSync(source, stamp, stamp);
  const grade = run("cpu", student);
  assert.equal(grade.status, 0, grade.stderr);
  assert.equal(grade.stdout.match(/PASS CPU/g)?.length, 4);
  const replay = run("replay");
  assert.equal(replay.status, 0, replay.stderr);
  assert.equal(replay.stdout.match(/median_ms=/g)?.length, 8);
});

test("CUDA walk links its actual readings and assembles the standalone first kernel exactly", () => {
  const keys = cudaStops.map((s) => s.key);
  assert.equal(new Set(keys).size, keys.length);
  for (const key of keys) assert.ok(chaptersByKey.has(key), key);
  const sections = chaptersByKey.get("cuda/first-launch").chapter.sections;
  const chunks = sections.flatMap((s) =>
    s.code?.language.includes("first-add.cu（") ? [s.code.source] : [],
  );
  assert.equal(chunks.length, 3);
  assert.equal(
    chunks.join("\n\n") + "\n",
    readFileSync(
      new URL("../public/infra-textbook/first-add.cu", import.meta.url),
      "utf8",
    ),
  );
});

test("every displayed shared slot uses the physical matrix offset or zero, and every valid output equals an independent dot product", () => {
  for (const example of threadCases) {
    const { a, b } = example;
    const m = a.length,
      k = b.length,
      n = b[0].length;
    for (let r = 0; r < Math.ceil(m / tileSide) * tileSide; r++)
      for (let c = 0; c < Math.ceil(n / tileSide) * tileSide; c++) {
        let carry = 0;
        for (let p = 0; p < Math.ceil(k / tileSide); p++) {
          const f = inspectThread(example, r, c, p);
          assert.equal(f.before, carry);
          for (const [matrix, cells] of [
            [a, f.left],
            [b, f.right],
          ])
            for (const line of cells)
              for (const entry of line) {
                const valid = entry.row < matrix.length && entry.col < matrix[0].length;
                assert.equal(entry.value, valid ? matrix[entry.row][entry.col] : 0);
                assert.equal(
                  entry.offset,
                  valid ? entry.row * matrix[0].length + entry.col : null,
                );
              }
          carry = f.after;
          assert.equal(f.last, p === Math.ceil(k / tileSide) - 1);
          assert.equal(f.valid, r < m && c < n);
        }
        if (r < m && c < n)
          assert.equal(
            carry,
            a[r].reduce((v, x, j) => v + x * b[j][c], 0),
          );
      }
  }
  const padded = inspectThread(threadCases[1], 2, 3, 0);
  assert.equal(padded.valid, false);
  assert.equal(padded.left[padded.ty][padded.tx].value, 2);
  assert.equal(padded.right[padded.ty][padded.tx].offset, null);
});
