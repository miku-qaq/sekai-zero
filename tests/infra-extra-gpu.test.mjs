import assert from "node:assert/strict";
import test from "node:test";
import {
  extraGpuSimulations as models,
  extraGpuLessons,
} from "../lib/infra-simulation-extra-gpu.ts";

const metric = (frame, label) => new Map(frame.metrics).get(label);
const value = (cell) => (typeof cell === "object" ? cell.text : cell);
const diagram = (frame) => frame.diagrams[0].rows.map((row) => row.cells.map(value));
const final = (id, params) => models[id].frames(params).at(-1);
const ints = (n) => Array.from({ length: n }, (_, i) => i);

test("supplemental models have matching lesson links and accessible diagrams for every preset", () => {
  assert.deepEqual(Object.keys(models).sort(), Object.keys(extraGpuLessons).sort());
  for (const model of Object.values(models)) {
    const combinations = model.knobs.reduce(
      (all, k) => all.flatMap((p) => k.values.map((v) => ({ ...p, [k.key]: v }))),
      [{}],
    );
    for (const params of combinations) {
      const frames = model.frames(params);
      assert(frames.length >= 2);
      for (const frame of frames) {
        assert(
          frame.title && frame.formula && frame.explanation && frame.diagrams.length,
        );
        assert.doesNotMatch(JSON.stringify(frame), /NaN|Infinity|undefined/);
        for (const chart of frame.diagrams) {
          assert(chart.title && chart.columns.length);
          for (const row of chart.rows)
            assert.equal(row.cells.length, chart.columns.length);
        }
      }
    }
  }
});

test("word broadcasts collapse across lanes; stride and padding select the expected banks", () => {
  function gcd(a, b) {
    return b ? gcd(b, a % b) : a;
  }
  for (const stride of [0, 1, 2, 4, 8, 16, 32, 33])
    for (const lanes of [8, 16, 32]) {
      const trace = models["shared-banks"].frames({ stride, lanes });
      for (const [i, f] of trace.entries()) {
        const n = 8 * i;
        const reachable = 32 / gcd(stride, 32);
        const maxPerBank = stride === 0 ? Number(n > 0) : Math.ceil(n / reachable);
        assert.equal(metric(f, "模型服务轮数"), maxPerBank);
        assert.equal(metric(f, "不同字地址"), stride === 0 ? Number(n > 0) : n);
        assert.equal(
          diagram(f)
            .flat()
            .reduce((s, v) => s + v, 0),
          metric(f, "不同字地址"),
        );
      }
    }
});

test("divergent paths account for every issued lane and skip empty arms", () => {
  for (const takeA of [0, 8, 16, 24, 32])
    for (const workA of [1, 3, 6]) {
      const trace = models["warp-divergence"].frames({ takeA, workA });
      const maskCounts = trace.slice(1, -1).map(
        (f) =>
          diagram(f)
            .flat()
            .filter((s) => s === "执行").length,
      );
      assert.deepEqual(maskCounts, [
        ...Array(takeA ? workA : 0).fill(takeA),
        ...Array(takeA < 32 ? 2 : 0).fill(32 - takeA),
      ]);
      const f = trace.at(-1);
      assert.equal(metric(f, "有效 lane·指令"), takeA * workA + (32 - takeA) * 2);
      assert.equal(metric(f, "可用 lane·指令"), 32 * maskCounts.length);
    }
});

test("occupancy matches exhaustive block placement under the modeled quotas", () => {
  for (const threads of [64, 128, 256, 512])
    for (const registers of [24, 32, 33, 48, 64, 96, 128])
      for (const shared of [0, 8, 16, 32]) {
        let blocks = 0;
        // Count eight-register batches of 32 lanes, then find the largest feasible SM allocation.
        const granulesPerWarp = Math.floor((registers + 7) / 8);
        const regsPerBlock = (threads / 32) * granulesPerWarp * 256;
        for (let b = 1; b <= 32; b++)
          if (b * threads <= 2048 && b * regsPerBlock <= 65536 && b * shared <= 64)
            blocks = b;
        const f = final("register-occupancy", { threads, registers, shared });
        assert.equal(metric(f, "每块分配寄存器"), regsPerBlock);
        assert.equal(metric(f, "驻留 block 上界"), blocks);
        assert.equal(
          metric(f, "理论 occupancy"),
          (((blocks * threads) / 2048) * 100).toFixed(1) + "%",
        );
      }
  assert.equal(
    metric(
      final("register-occupancy", { threads: 256, registers: 32, shared: 0 }),
      "驻留 block 上界",
    ),
    8,
  );
  assert.equal(
    metric(
      final("register-occupancy", { threads: 256, registers: 33, shared: 0 }),
      "驻留 block 上界",
    ),
    6,
  );
});

test("stream and graph replay agree with closed-form two-stage makespans", () => {
  for (const iterations of [1, 2, 4, 8])
    for (const launch of [1, 3, 6])
      for (const kernel of [1, 3, 8]) {
        const trace = models["cuda-graphs"].frames({ iterations, launch, kernel });
        for (let i = 1; i <= iterations; i++) {
          const basic = launch + kernel + (3 * i - 1) * Math.max(launch, kernel);
          const grouped =
            8 + launch + 3 * kernel + (i - 1) * Math.max(launch, 3 * kernel);
          const f = trace[i];
          assert.equal(metric(f, "普通路径结束"), basic);
          assert.equal(metric(f, "图路径结束"), grouped);
          const [native, graph] = diagram(f);
          assert.equal(native[3], basic);
          assert.equal(graph[3], grouped);
          assert.equal(native[0], 3 * i * launch);
          assert.equal(graph[0], 8 + i * launch);
          for (let j = 2; j <= 3; j++) assert.equal(graph[j] - graph[j - 1], kernel);
        }
      }
});

test("padded 16×16×16 matrix tiles reproduce a separately indexed dot product for each K slice", () => {
  for (const m of [8, 16, 24, 32])
    for (const n of [16, 24])
      for (const k of [8, 16, 24, 32]) {
        const a = ints(m).map((row) => ints(k).map((q) => ((row + q) % 3) - 1));
        const b = ints(k).map((q) => ints(n).map((col) => ((q + 2 * col) % 5) - 2));
        const trace = models["tensor-core-tiles"].frames({ m, n, k });
        for (const [step, f] of trace.entries()) {
          const end = Math.min(k, 16 * step);
          const expected = a[m - 1]
            .slice(0, end)
            .reduce((sum, x, q) => sum + x * b[q][n - 1], 0);
          assert.equal(metric(f, "右下角累加值"), expected);
          assert.equal(metric(f, "累计有效 FMA"), m * n * end);
          const covered = 16 ** 3 * step * diagram(f).flat().length;
          assert.equal(metric(f, "整块覆盖的 FMA 位置"), covered);
          assert.equal(
            diagram(f)
              .flat()
              .reduce((sum, x) => sum + x, 0),
            m * n,
          );
        }
      }
});

test("online attention matches dense causal softmax after every tile, including fully masked tiles", () => {
  const scores = [-2, 1, -1, 3, 0, 4, -3, 2],
    values = [2, -1, 3, 0.5, 4, -2, 1, 5];
  for (const block of [1, 2, 4, 8])
    for (const query of [0, 2, 5, 7])
      for (const offset of [0, 1000]) {
        const trace = models["online-attention"].frames({ block, query, offset });
        for (let step = 1; step < trace.length; step++) {
          const prefix = scores.slice(0, Math.min(query + 1, step * block));
          const max = Math.max(...prefix);
          const weights = prefix.map((score) => Math.exp(score - max));
          const norm = weights.reduce((a, b) => a + b, 0);
          const numerator = weights.reduce((sum, w, j) => sum + w * values[j], 0);
          const f = trace[step];
          assert.equal(metric(f, "运行最大值 m"), max + offset);
          assert(Math.abs(metric(f, "正规化因子 ℓ") - norm) < 1e-7);
          assert(Math.abs(metric(f, "加权和 z") - numerator) < 1e-7);
          assert(Math.abs(metric(f, "输出 O") - numerator / norm) < 1e-7);
        }
      }
});
