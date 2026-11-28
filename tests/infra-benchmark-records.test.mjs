import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { quantile } from "../content/infra/benchmark-analysis.ts";

const dir = new URL("../public/infra-bench/", import.meta.url);
async function record(file) {
  return JSON.parse(await readFile(new URL(file, dir), "utf8"));
}
async function digest(file) {
  return createHash("sha256")
    .update(await readFile(new URL(file, dir)))
    .digest("hex");
}
function validSamples(list, n) {
  assert.equal(list.length, n);
  assert.ok(list.every((x) => Number.isFinite(x) && x > 0));
}
test("benchmarks interpolate quartiles without mutating acquisition order", () => {
  const input = [8, 2, 7, 1];
  assert.equal(quantile(input, 0.25), 1.75);
  assert.equal(quantile(input, 0.5), 4.5);
  assert.equal(quantile(input, 1), 8);
  assert.deepEqual(input, [8, 2, 7, 1]);
  for (const [x, p] of [
    [[], 0.5],
    [[NaN], 0.5],
    [[1], -1],
  ])
    assert.throws(() => quantile(x, p));
});
test("anonymous evidence identifies exact source bytes and checked hardware paths", async () => {
  const captures = [
    ["attention-results.json", "attention-tiles.py"],
    ["cuda-results.json", "cuda-attention.cu", "collect-cuda.py"],
    ["nccl-results.json", "nccl-buckets.cu", "collect-nccl.py"],
    ["ddp-results.json", "ddp-buckets.py"],
    ["cuda-trace.json", "cuda-attention.cu", "extract-trace.py"],
    ["nccl-trace.json", "nccl-buckets.cu", "extract-nccl-trace.py"],
    ["row-softmax-check.json", "../infra-labs/row-softmax.cu"],
  ];
  for (const [name, src, collector] of captures) {
    const data = await record(name);
    assert.equal(data.source_sha256, await digest(src), name);
    if (collector) assert.equal(data.collector_sha256, await digest(collector), name);
    assert.doesNotMatch(
      JSON.stringify(data),
      /\/Users\/|\/home\/|\/tmp\/|GPU-[a-f\d-]{10,}|(?:nevermore|titan-[1-9])/i,
    );
  }
  const softmax = await record("row-softmax-check.json");
  assert.ok(softmax.output.some((s) => s.includes("PASS row-softmax CUDA")));
});
test("both attention backends preserve the FP64 reference and their workspace accounting", async () => {
  const apple = await record("attention-results.json");
  const native = await record("cuda-results.json");
  assert.deepEqual(new Set(apple.cases.map((c) => c.device)), new Set(["cpu", "mps"]));
  assert.ok(native.cases.some((c) => c.length % 32 !== 0));
  for (const doc of [apple, native])
    for (const c of doc.cases) {
      for (const mode of ["dense", "tiled"]) {
        validSamples(c.samples_ms[mode], doc.timing.samples_per_variant);
        assert.ok(c.max_abs_error[mode] >= 0 && c.max_abs_error[mode] < 1e-5);
      }
      const expected = c.heads * c.length * c.length * 4;
      if (c.device) {
        assert.equal(c.largest_score_tensor_bytes.dense, expected);
        assert.equal(
          c.largest_score_tensor_bytes.tiled,
          4 * c.heads * Math.min(c.tile_q, c.length) * Math.min(c.tile_k, c.length),
        );
      } else {
        assert.deepEqual(c.explicit_score_buffer_bytes, { dense: expected, tiled: 0 });
        assert.equal(c.shared_kv_tile_bytes_per_block, 2 * c.tile_k * c.head_dim * 4);
      }
    }
});
test("timed buckets, gradients and device activities reconcile", async () => {
  const nccl = await record("nccl-results.json");
  assert.equal(nccl.environment.devices.length, 2);
  assert.equal(nccl.cases.length, 9);
  for (const size of [65536, 1048576, 16777216]) {
    const cases = nccl.cases.filter((c) => c.bytes_per_rank === size);
    assert.deepEqual(
      cases.map((c) => c.buckets),
      [1, 4, 16],
    );
    for (const c of cases) {
      assert.equal(c.checked_elements_per_rank * 4, size);
      validSamples(c.samples_ms, nccl.timing.samples_per_variant);
    }
  }
  const ddp = await record("ddp-results.json");
  assert.equal(ddp.environment.ranks, 2);
  for (const c of ddp.cases) {
    validSamples(c.samples_ms, ddp.timing.samples_per_variant);
    assert.ok(c.max_abs_error >= 0 && c.max_abs_error < 1e-7);
    assert.equal(c.trace_by_rank.length, 2);
    for (const rank of c.trace_by_rank) {
      assert.equal(
        rank.reduce((s, e) => s + e.bytes, 0),
        ddp.model.gradient_bytes_per_rank,
      );
      assert.ok(rank.every((e) => 0 <= e.ready_ms && e.ready_ms <= e.done_ms));
    }
  }
  assert.ok(
    ddp.cases[0].trace_by_rank[0].length > ddp.cases[1].trace_by_rank[0].length,
  );
  const tr = await record("cuda-trace.json");
  assert.deepEqual(
    tr.events.map((x) => x.stage),
    ["QK", "softmax", "PV", "tiled"],
  );
  assert.ok(
    tr.events.every(
      (e, i) =>
        e.duration_us > 0 &&
        (!i ||
          e.start_us >=
            tr.events[i - 1].start_us + tr.events[i - 1].duration_us - 0.01),
    ),
  );
  const net = await record("nccl-trace.json");
  for (const rank of [0, 1]) {
    const rows = net.events.filter((e) => e.rank === rank);
    assert.deepEqual(
      rows.map((e) => e.bucket),
      [0, 1, 2, 3],
    );
    assert.ok(
      rows.every(
        (e) => e.start_us >= 0 && e.duration_us > 0 && e.name.includes("AllReduce"),
      ),
    );
  }
});
