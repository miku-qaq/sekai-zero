import assert from "node:assert/strict";
import test from "node:test";
import { catalog } from "../content/infra/catalog.ts";
import { networkSimulations, networkLessons } from "../lib/infra-simulation-network.ts";

const range = (n) => Array.from({ length: n }, (_, i) => i);
const sum = (values) => values.reduce((total, v) => total + v, 0);
const frames = (id, params) => networkSimulations[id].frames(params);
const metrics = (frame) => Object.fromEntries(frame.metrics);
const rows = (frame) =>
  frame.diagrams[0].rows.map((row) =>
    row.cells.map((c) => (typeof c === "object" ? c.text : c)),
  );
function close(actual, expected, tolerance = 1e-6) {
  assert.ok(
    typeof actual === "number" && Math.abs(actual - expected) <= tolerance,
    actual + " vs " + expected,
  );
}

test("all network lab knob combinations produce finite rectangular snapshots and target published lessons", () => {
  assert.deepEqual(
    Object.keys(networkLessons).sort(),
    Object.keys(networkSimulations).sort(),
  );
  const lessons = new Set(catalog.map((lesson) => lesson.id));
  for (const [id, model] of Object.entries(networkSimulations)) {
    assert.ok(lessons.has(networkLessons[id]), id);
    assert.equal(new URL(model.source[1]).protocol, "https:");
    const settings = model.knobs.reduce(
      (configs, k) =>
        configs.flatMap((c) => k.values.map((value) => ({ ...c, [k.key]: value }))),
      [{}],
    );
    for (const params of settings) {
      const trace = model.frames(params);
      assert.ok(trace.length >= 2);
      for (const f of trace) {
        assert.ok(
          f.title &&
            f.formula &&
            f.explanation &&
            f.metrics.length &&
            f.diagrams.length,
          id,
        );
        for (const d of f.diagrams)
          for (const row of d.rows) {
            assert.equal(row.cells.length, d.columns.length, id);
            for (const c of row.cells) {
              const value = typeof c === "object" ? c.text : c;
              assert.ok(
                (typeof value === "string" && value.length) || Number.isFinite(value),
                id,
              );
            }
          }
        assert.doesNotMatch(JSON.stringify(f), /NaN|Infinity|undefined/);
      }
    }
  }
});

test("tree conserves the reduction at each gather level and broadcast copies the completed sum", () => {
  for (const n of [2, 4, 8]) {
    const trace = frames("tree-allreduce", { ranks: n, words: 4 }),
      depth = Math.log2(n),
      total = (n * (n + 1)) / 2;
    assert.equal(trace.length, 2 * depth + 1);
    for (const [i, f] of trace.entries()) {
      const present = rows(f)
        .map((c) => c[0])
        .filter((v) => typeof v === "number");
      if (i <= depth) {
        assert.equal(sum(present), total);
        assert.equal(present.length, n / 2 ** i);
      } else {
        assert.deepEqual(present, Array(2 ** (i - depth)).fill(total));
      }
    }
    assert.equal(metrics(trace.at(-1))["累计发送字节"], 2 * (n - 1) * 4 * 4);
  }
});

test("pairwise collectives preserve source block order and send one block per remote peer", () => {
  for (const id of ["all-gather", "reduce-scatter", "all-to-all"])
    for (const n of [2, 3, 4]) {
      const trace = frames(id, { ranks: n, words: 16 });
      assert.equal(trace.length, n + 1);
      for (const [i, f] of trace.entries()) {
        const result = rows(f);
        for (const dst of range(n)) {
          const values = result[dst].slice(0, n);
          assert.equal(values.filter((v) => v !== "—").length, i);
          const input = range(n).map(
            (src) => 10 * (src + 1) + (id === "all-gather" ? 0 : dst),
          );
          if (i === n) assert.deepEqual(values, input);
          if (id === "reduce-scatter")
            assert.equal(result[dst][n], sum(values.filter(Number.isFinite)));
        }
        assert.equal(metrics(f)["每 rank 远端发送字节"], Math.max(0, i - 1) * 64);
      }
    }
});

test("hierarchical schedules conserve cross-node volume and obey the pipeline lower bound", () => {
  for (const chunks of [1, 2, 4])
    for (const remote of [1, 2, 4])
      for (const overlap of [0, 1]) {
        const trace = frames("hierarchical-overlap", { chunks, remote, overlap });
        const expected = overlap ? 2 + chunks * remote : chunks * (remote + 2);
        assert.equal(trace.length, expected + 1);
        for (const f of trace)
          for (const [c, row] of rows(f).entries()) {
            if (row[4] !== "—") assert.equal(row[4], row[3]);
            if (row[3] !== "—") {
              assert.equal(row[1] + row[2], row[3]);
              assert.equal(row[3], 4 * c + 10);
            }
          }
        assert.equal(
          metrics(trace.at(-1))["已完成的双向跨机载荷（B）"],
          chunks * 2 * 4,
        );
        assert.deepEqual(
          rows(trace.at(-1)).map((r) => r[4]),
          range(chunks).map((c) => 10 + 4 * c),
        );
      }
});

test("column- and row-sharded TP reproduce a dense MLP after ReLU", () => {
  const w1 = [
      [1, -1, 2, 1],
      [0, 2, -2, -3],
    ],
    w2 = [
      [1, 2],
      [-1, 2],
      [3, -1],
      [2, 1],
    ];
  const matmul = (x, w) =>
    range(w[0].length).map((j) => sum(x.map((a, i) => a * w[i][j])));
  for (const x of [-1, 1, 3])
    for (const tp of [1, 2, 4]) {
      const h = matmul([x, 1], w1).map((a) => Math.max(0, a)),
        y = matmul(h, w2);
      const trace = frames("tensor-parallel", { x, tp });
      assert.deepEqual(
        rows(trace[2]).flatMap((row) => JSON.parse(row[2])),
        h,
      );
      for (const row of rows(trace.at(-1))) assert.deepEqual(JSON.parse(row[4]), y);
      assert.equal(metrics(trace.at(-1))["跨 rank 归约的逻辑元素数"], tp > 1 ? 2 : 0);
    }
});

test("checkpoint schedules recompute only missing intermediates and give a finite-difference gradient", () => {
  const forward = (x) =>
    range(6).reduce((value, i) => Math.tanh(value + (i + 1) / 10), x);
  const h = 1e-5,
    start = 0.25,
    derivative = (forward(start + h) - forward(start - h)) / (2 * h);
  for (const interval of [1, 2, 3, 6]) {
    const trace = frames("activation-checkpoint", { interval });
    assert.equal(metrics(trace[6])["当前驻留值"], 1 + 6 / interval);
    const last = metrics(trace.at(-1));
    assert.equal(last["累计重算层数"], 6 - 6 / interval);
    assert.equal(last["梯度所处层"], 0);
    assert.equal(last["当前驻留值"], 1);
    close(last["该层梯度"], derivative);
    assert.equal(
      last["迄今峰值"],
      Math.max(...trace.map((f) => metrics(f)["当前驻留值"])),
    );
  }
});

test("ring attention agrees at every hop with dense softmax over all visible visited keys", () => {
  for (const ranks of [2, 4])
    for (const causal of [0, 1])
      for (const bias of [0, 1000]) {
        const trace = frames("ring-attention", { ranks, causal, bias });
        const visited = range(ranks).map(() => []);
        for (const [step, f] of trace.entries()) {
          if (!step) continue;
          for (const [r, row] of rows(f).entries()) {
            const owner = row[0];
            assert.ok(!visited[r].includes(owner));
            visited[r].push(owner);
            const keys = visited[r]
              .flatMap((owner) => [2 * owner, 2 * owner + 1])
              .filter((j) => !causal || j <= 2 * r + 1);
            const scores = keys.map((j) => ((r + 1) / 2) * (j - 2));
            const mx = Math.max(...scores),
              weights = scores.map((v) => Math.exp(v - mx));
            const numerator = sum(weights.map((w, i) => w * ((keys[i] % 3) - 1)));
            assert.equal(row[2], keys.length);
            close(row[3], mx + bias);
            close(row[4], sum(weights));
            close(row[5], numerator);
            close(row[6], numerator / sum(weights));
          }
        }
        for (const destinations of visited)
          assert.equal(new Set(destinations).size, ranks);
      }
});

test("FSDP shards follow full-shard lifetimes and the step matches a dense finite-difference update", () => {
  const initial = [1, 2, -1, 0];
  for (const ranks of [2, 4])
    for (const lr of [0.125, 0.25, 0.5]) {
      function denseLoss(w) {
        return (
          sum(
            range(ranks).map((r) => {
              const prediction = sum(
                w.map((wj, j) => wj * ((j % ranks === r ? 1 : 0) + j / 4)),
              );
              return prediction ** 2 / 2;
            }),
          ) / ranks
        );
      }
      const delta = 1e-5;
      const expected = initial.map((v, j) => {
        const hi = [...initial],
          lo = [...initial];
        hi[j] += delta;
        lo[j] -= delta;
        return v - (lr * (denseLoss(hi) - denseLoss(lo))) / (2 * delta);
      });
      const trace = frames("fsdp-step", { ranks, lr }),
        width = 4 / ranks;
      assert.deepEqual(
        trace.map((f) => metrics(f)["每 rank 可见参数数"]),
        [width, 4, width, 4, 4, width, width],
      );
      rows(trace.at(-1))
        .flatMap((row) => JSON.parse(row[1]))
        .forEach((v, i) => close(v, expected[i]));
    }
});

test("logical axis groups differ in exactly one coordinate and reflect physical node placement", () => {
  for (const layout of [0, 1])
    for (const rank of range(8)) {
      const trace = frames("device-mesh", { rank, layout });
      for (const step of [1, 2, 3]) {
        const table = rows(trace[step]),
          members = table.filter((row) => row[4] === "成员");
        assert.equal(table[rank][4], "成员");
        assert.equal(members.length, 2);
        for (const coord of [1, 2, 3])
          assert.equal(
            new Set(members.map((row) => row[coord])).size,
            coord === step ? 2 : 1,
          );
        const nodes = new Set(members.map((row) => row[0])).size;
        assert.equal(nodes, (layout === 0 ? step === 3 : step === 2) ? 2 : 1);
      }
    }
});

test("MFU calculation uses global tokens and total peak; modeled memory uses per-rank live bytes", () => {
  for (const dp of [1, 2, 4])
    for (const batch of [1, 2, 4])
      for (const milliseconds of [250, 500, 1000]) {
        const trace = frames("mfu-memory", { dp, batch, milliseconds });
        const last = metrics(trace.at(-1));
        assert.equal(last["全局有效 token"], dp * batch * 512);
        assert.equal(last["模型 FLOP"], dp * batch * 512 * 6e9);
        close(
          last["估算 MFU (%)"],
          (100 * (batch * 512 * 6e9)) / ((100e12 * milliseconds) / 1000),
        );
        assert.equal(last["每 rank 迄今峰值字节"], 16e9 + batch * 16 * 2 ** 20);
        for (const f of trace)
          assert.equal(metrics(f)["每 rank 当前字节"], sum(rows(f)[0]));
      }
});
