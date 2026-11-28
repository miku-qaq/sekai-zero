import assert from "node:assert/strict";
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { lessons } from "../content/infra/catalog.ts";
import { learningAudit } from "../content/infra/audit-learning.ts";
import { codingTasks, levels, questionBank } from "../content/infra/practice.ts";
import {
  answered,
  correct,
  decodeAttempt,
  freshAttempt,
  numeric,
  questions,
} from "../lib/infra-exam.ts";

test("practice links resolve; both forms cover the same four skills with distinct questions", () => {
  const ids = new Set(lessons.map((l) => l.id));
  for (const entry of [...codingTasks, ...questionBank])
    assert.ok(ids.has(entry.lesson), entry.lesson);
  assert.equal(new Set(questionBank.map((q) => q.id)).size, questionBank.length);
  for (const level of levels) {
    const a = questions(level, freshAttempt("a")),
      b = questions(level, freshAttempt("b"));
    assert.equal(a.length, 4);
    assert.deepEqual(
      a.map((q) => q.area),
      b.map((q) => q.area),
    );
    assert.ok(a.every((q) => !b.some((other) => q.id === other.id)));
    for (const q of [...a, ...b]) {
      assert.ok(
        answered(q, String(q.answer)) &&
          correct(q, { ...freshAttempt(), answers: { [q.id]: String(q.answer) } }),
      );
      assert.equal(answered(q, ""), false);
    }
  }
});

test("exam reload retains submitted answers, rejects invalid numeric and incomplete states, and scopes retries", () => {
  for (const raw of [" ", "NaN", "Infinity", "0x1", "12ms"])
    assert.equal(numeric(raw), undefined);
  assert.equal(numeric(" -.12e2 "), -12);
  const level = "进阶",
    form = freshAttempt(),
    paper = questions(level, form);
  assert.equal(
    answered(
      paper.find((q) => q.options),
      "99",
    ),
    false,
  );
  const draft = { ...form, answers: { [paper[0].id]: "0" } };
  assert.equal(
    decodeAttempt(JSON.stringify({ ...draft, submitted: true, version: 1 }), level)
      .submitted,
    false,
  );
  const done = {
    ...form,
    submitted: true,
    answers: Object.fromEntries(paper.map((q) => [q.id, String(q.answer)])),
  };
  assert.deepEqual(decodeAttempt(JSON.stringify({ ...done, version: 1 }), level), done);
  const retry = { ...freshAttempt(), only: [paper[1].id, paper[3].id] };
  assert.deepEqual(
    questions(
      level,
      decodeAttempt(JSON.stringify({ ...retry, version: 1 }), level),
    ).map((q) => q.id),
    retry.only,
  );
  for (const broken of ["null", "{", JSON.stringify({ version: 2 })])
    assert.deepEqual(decodeAttempt(broken, level), freshAttempt());
});

test("every reviewed learning chapter has its own verified mechanism, constraints and real references", () => {
  const relevant = lessons.filter((l) =>
    ["00", "01", "02", "06", "12"].includes(l.module),
  );
  assert.deepEqual(
    new Set(Object.keys(learningAudit)),
    new Set(relevant.map((l) => l.id)),
  );
  for (const l of relevant) {
    const row = learningAudit[l.id];
    assert.ok(
      row.standardTitle && row.concepts.length >= 2 && row.check && row.boundary,
    );
    assert.ok(
      l.references.some((s) => s.url === row.source),
      l.id,
    );
  }
});

test("offline Python starter reports missing solutions; reference passes 40 public cases", () => {
  const dir = mkdtempSync(join(tmpdir(), "infra-practice-"));
  const source = (file) => new URL("../public/infra-practice/" + file, import.meta.url);
  try {
    const run = (caseId) =>
      spawnSync(
        process.platform === "win32" ? "python" : "python3",
        ["-B", "grade.py", caseId],
        { cwd: dir, encoding: "utf8", timeout: 20000 },
      );
    copyFileSync(source("grade.py"), join(dir, "grade.py"));
    copyFileSync(source("training_tasks.py"), join(dir, "training_tasks.py"));
    const missing = run("ring");
    assert.equal(missing.status, 1, missing.stderr);
    assert.match(missing.stdout, /0\/7 cases passed/);
    copyFileSync(source("solutions.py"), join(dir, "training_tasks.py"));
    const reference = run("all");
    assert.equal(reference.status, 0, reference.stdout + reference.stderr);
    assert.match(reference.stdout, /40\/40 cases passed/);
    const grader = readFileSync(source("grade.py"), "utf8");
    for (const t of codingTasks) assert.ok(grader.includes('"' + t.id + '":'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
