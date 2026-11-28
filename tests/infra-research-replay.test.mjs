import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const script = fileURLToPath(
  new URL("../public/infra-textbook/research-replay.py", import.meta.url),
);
const raw = fileURLToPath(
  new URL("../public/infra-bench/nccl-results.json", import.meta.url),
);
const replay = (file, bytes) =>
  spawnSync(
    process.platform === "win32" ? "python" : "python3",
    [script, file, "--bytes", String(bytes)],
    { encoding: "utf8" },
  );

test("research replay recovers the observed paired-round differences", () => {
  for (const [bytes, delta] of [
    [65536, "0.110063"],
    [1048576, "0.294593"],
  ]) {
    const run = replay(raw, bytes);
    assert.equal(run.status, 0, run.stderr);
    assert.ok(run.stdout.includes("rounds=9"));
    assert.ok(run.stdout.includes("paired_delta_ms=" + delta));
  }
});

test("research replay detects changes to pairing, ambiguous repeats and infinite timers", (t) => {
  const root = mkdtempSync(join(tmpdir(), "timing-replay-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const file = join(root, "data.json");
  const sample = (buckets, samples_ms) => ({ bytes_per_rank: 1, buckets, samples_ms });
  const probe = (cases) => {
    writeFileSync(file, JSON.stringify({ cases }));
    return replay(file, 1);
  };
  const a = sample(1, [1, 2, 101]);
  const b = sample(16, [1, 102, 103]);
  assert.match(
    probe([a, b]).stdout,
    /sixteen_buckets_ms=102.000000 paired_delta_ms=2.000000/,
  );
  assert.match(
    probe([a, sample(16, [103, 102, 1])]).stdout,
    /sixteen_buckets_ms=102.000000 paired_delta_ms=100.000000/,
  );
  assert.match(probe([a, b, b]).stderr, /ambiguous repeat/);
  writeFileSync(
    file,
    JSON.stringify({ cases: [a, b] }).replace("[1,102,103]", "[1,1e999,103]"),
  );
  const nonfinite = replay(file, 1);
  assert.notEqual(nonfinite.status, 0);
  assert.match(nonfinite.stderr, /finite positive/);
});
