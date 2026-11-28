import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { moeBooks } from "../content/infra/books/moe.ts";

test("published expert forward timings use the distributed code actually measured", () => {
  const directory = new URL("../public/infra-projects/experts/", import.meta.url);
  const data = JSON.parse(readFileSync(new URL("observations.json", directory)));
  assert.equal(data.device, "cpu");
  assert.equal(data.ranks, 2);
  assert.equal(data.expert_layout, "padded");
  assert.equal(data.timed_pairs, 9);
  assert.deepEqual(Object.keys(data.source_sha256).sort(), [
    "dispatch.py",
    "grouped.py",
    "layers.py",
    "train.py",
  ]);
  for (const [name, hash] of Object.entries(data.source_sha256)) {
    const code = readFileSync(new URL(name, directory));
    assert.equal(createHash("sha256").update(code).digest("hex"), hash, name);
  }
  const research = moeBooks
    .find((book) => book.id === "moe")
    .parts.flatMap((part) => part.chapters)
    .find((ch) => ch.id === "research");
  const findings = research.sections.flatMap((section) => section.paragraphs).join(" ");
  for (const label of ["serial", "async"]) {
    const values = data.max_rank_wall_ns[label];
    assert.equal(values.length, data.timed_pairs);
    assert.ok(values.every((v) => Number.isInteger(v) && v > 0));
    const median = [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
    assert.ok(findings.includes((median / 1e6).toFixed(3) + " ms"), label);
  }
});
