import assert from "node:assert/strict";
import test from "node:test";
import { simulations } from "../lib/infra-simulation.ts";
import { defaults } from "../lib/infra-simulation-model.ts";

function frames(id, parameters = {}) {
  const model = simulations[id];
  return model.frames({ ...defaults(model), ...parameters });
}

function metric(frame, name) {
  return Object.fromEntries(frame.metrics)[name];
}

function row(frame, label, diagram = 0) {
  return frame.diagrams[diagram].rows
    .find((r) => r.label === label)
    .cells.map((c) => (typeof c === "object" ? c.text : c));
}

test("all simulation models produce accessible rectangular diagrams at every parameter setting", () => {
  for (const model of Object.values(simulations)) {
    assert.match(model.source[1], /^https:\/\//);
    const configurations = model.knobs.reduce(
      (cases, k) => cases.flatMap((c) => k.values.map((v) => ({ ...c, [k.key]: v }))),
      [{}],
    );
    for (const configuration of configurations) {
      const steps = model.frames(configuration);
      assert.ok(steps.length > 1, model.title);
      for (const f of steps) {
        assert.ok(f.title && f.formula && f.explanation);
        assert.ok(f.metrics.length > 0 && f.diagrams.length > 0);
        for (const diagram of f.diagrams) {
          assert.ok(diagram.title && diagram.columns.length);
          for (const r of diagram.rows)
            assert.equal(r.cells.length, diagram.columns.length, model.title);
        }
        assert.doesNotMatch(JSON.stringify(f), /undefined|NaN|Infinity/);
      }
    }
  }
});

test("pointer rebinding changes the selected object through an alias to the pointer", () => {
  for (const offset of [1, 2, 3]) {
    const f = frames("pointers", { offset });
    assert.equal(metric(f[4], "*q"), 2);
    assert.equal(metric(f.at(-1), "*q"), 9);
    assert.equal(metric(f.at(-1), "p"), metric(f.at(-1), "q"));
    assert.equal(row(f.at(-1), "a[i]")[offset], 9);
  }
});

test("SM resources conserve blocks and mapping accounts for tail threads", () => {
  for (const smem of [8, 16, 32, 64]) {
    for (const f of frames("gpu-architecture", { threads: 128, smem })) {
      assert.equal(
        metric(f, "等待分配") +
          metric(f, "驻留 warp 总数") / 4 +
          metric(f, "已完成 block"),
        12,
      );
    }
  }
  const f = frames("cuda-model", { n: 21, b: 8 });
  assert.equal(f.length, 4); // launch configuration, followed by each logical block
  assert.equal(metric(f.at(-1), "本块跳过线程"), 3);
  assert.equal(
    metric(frames("cuda-model", { n: 35, b: 16 }).at(-1), "本块跳过线程"),
    13,
  );
  assert.equal(
    f.reduce((n, s) => n + metric(s, "本块有效线程"), 0),
    21,
  );
});

test("eligible warps cover a dependency stall for the specified single-slot scheduler", () => {
  assert.equal(
    metric(frames("warp-scheduler", { warps: 1, latency: 4 }).at(-1), "空闲周期"),
    3,
  );
  const four = frames("warp-scheduler", { warps: 4, latency: 4 }).at(-1);
  assert.equal(metric(four, "空闲周期"), 0);
  assert.equal(metric(four, "累计发射"), 8);
});

test("device writes reach the host only after the explicit copy", () => {
  const f = frames("cuda-memory", { seed: 1 });
  assert.deepEqual(row(f[3], "Host"), [1, 2, 3, 4]);
  assert.deepEqual(row(f[3], "Device"), [2, 3, 4, 5]);
  assert.deepEqual(row(f[4], "Host"), row(f[3], "Device"));
  assert.equal(metric(f.at(-1), "设备分配"), "0 B");
});

test("warp loads cover four aligned sectors, five misaligned or 32 strided", () => {
  for (const [stride, offset, count] of [
    [1, 0, 4],
    [1, 1, 5],
    [8, 0, 32],
  ]) {
    const f = frames("memory-access", { stride, offset }).at(-1);
    assert.equal(metric(f, "sector 总量"), count + " × 32 B");
    assert.equal(metric(f, "有效请求"), "128 B");
  }
});

test("stream dependencies and separate engines bound the modeled makespan", () => {
  assert.equal(
    metric(frames("streams", { streams: 1, compute: 2 }).at(-1), "模型总时长"),
    "8 时隙",
  );
  assert.equal(
    metric(frames("streams", { streams: 2, compute: 2 }).at(-1), "模型总时长"),
    "6 时隙",
  );
  assert.equal(
    metric(frames("streams", { streams: 2, compute: 1 }).at(-1), "已返回主机的数据块"),
    2,
  );
});

test("roofline saturates at peak, including the exact ridge point", () => {
  const series = frames("roofline", { peak: 8, bw: 2 });
  assert.equal(series[0].plot.ceilings[0], 1);
  assert.equal(metric(series[3], "转折强度 P/B"), "4 FLOP/B");
  assert.equal(metric(series[3], "理论上界"), "8 TFLOP/s");
  assert.equal(metric(series.at(-1), "理论上界"), "8 TFLOP/s");
});

test("a tree conserves the sum across odd levels; every GEMM tile agrees with a scalar reference", () => {
  for (const n of [5, 8, 13, 16]) {
    const series = frames("reduce", { n });
    for (const f of series) assert.equal(metric(f, "部分和总和"), (n * (n + 1)) / 2);
    assert.equal(metric(series.at(-1), "累计加法"), n - 1);
  }
  for (const tile of [1, 2, 4]) {
    const f = frames("gemm", { tile }).at(-1);
    for (let i = 0; i < tile; i++) {
      for (let j = 0; j < tile; j++)
        assert.equal(row(f, "i=" + i, 2)[j], 4 * i + 10 + i + j + 1);
    }
    assert.equal(metric(f, "完成的 FMA"), 4 * tile * tile);
  }
});

test("ring reduce-scatter owns the diagonal, then all-gather replicates all chunk sums", () => {
  for (const ranks of [2, 3, 4]) {
    const series = frames("ring", { ranks, length: 4 });
    const expected = Array.from(
      { length: ranks },
      (_, k) => (10 * ranks * (ranks + 1)) / 2 + ranks * k,
    );
    for (let r = 0; r < ranks; r++) {
      assert.equal(row(series[ranks - 1], "rank " + r)[r], expected[r]);
      assert.deepEqual(row(series.at(-1), "rank " + r), expected);
    }
    assert.equal(series.length, 2 * (ranks - 1) + 1);
  }
});

test("DDP models the update obtained by a global mean loss", () => {
  const f = frames("parallelism", { ranks: 4, lr: 0.5 }).at(-1);
  for (let r = 0; r < 4; r++) {
    const values = row(f, "rank " + r);
    assert.equal(values[1], 2.25);
    assert.equal(values[3], -2.5);
  }
});

test("MoE preserves assignments, capacity and traffic even when an expert saturates", () => {
  for (const top of [1, 2]) {
    for (const capacity of [1, 2, 4, 8]) {
      const series = frames("moe", { top, bias: 6, capacity });
      for (const [s, f] of series.entries()) {
        const m = f.diagrams[1].rows.map((r) => r.cells);
        const kept = metric(f, "接受分派");
        assert.equal(kept + metric(f, "被拒分派"), s * top);
        assert.equal(m[0][0] + m[0][1] + m[1][0] + m[1][1], kept);
        assert.equal(m[0][1] + m[1][0], metric(f, "跨 rank 分派"));
        assert.ok(kept <= 4 * capacity);
      }
      assert.equal(metric(series.at(-1), "接受分派") >= capacity, true);
    }
  }
});

test("training models respect slot, payload and tile conservation", () => {
  for (const p of [2, 3, 4])
    for (const m of [1, 2, 4, 8]) {
      const trace = frames("pipeline", { p, m });
      assert.equal(trace.length, 2 * (p + m - 1));
      assert.equal(
        trace.reduce((n, f) => n + metric(f, "本槽工作阶段数"), 0),
        2 * p * m,
      );
    }
  for (const skew of [0, 1, 2, 3, 4])
    for (const tile of [2, 4, 8]) {
      const f = frames("grouped", { skew, tile }).at(-1);
      assert.equal(metric(f, "已处理有效行"), 16);
      assert.equal(metric(f, "行容量") - metric(f, "未使用行槽"), 16);
    }
  for (const grad of [2, 4, 6])
    for (const compute of [1, 2, 4]) {
      const trace = frames("contention", { grad, compute });
      for (const [t, f] of trace.entries())
        for (const label of ["均分", "交换优先"]) {
          const [a, g, c] = row(f, label);
          assert.equal(a + g, Math.max(0, 2 + grad - t));
          assert.ok(c >= 0);
        }
      assert.equal(
        metric(trace.at(-1), "交换优先模型步长"),
        Math.max(2 + grad, 2 + compute),
      );
    }
});
