import assert from "node:assert/strict";
import test from "node:test";
import { activities } from "../content/infra/interactives.ts";
import { lessons } from "../content/infra/catalog.ts";
import { workshopSimulations as models } from "../lib/infra-simulation-workshop.ts";

function metrics(frame) {
  return Object.fromEntries(frame.metrics);
}
function values(row) {
  return row.cells.map((cell) => (typeof cell === "object" ? cell.text : cell));
}

test("all three workshop activities resolve both from the reader and as standalone labs", () => {
  for (const [course, id] of [
    ["cpu-locality", "lru-cache"],
    ["sampling-policy", "nucleus-sampling"],
    ["trace-critical-path", "critical-path"],
  ]) {
    assert.equal(lessons.find((l) => l.id === course).simulator, id);
    const found = activities.filter((a) => a.id === id);
    assert.equal(found.length, 1);
    assert.deepEqual(
      [found[0].lesson, found[0].path, found[0].family],
      [course, `/infra/labs/${id}/`, "workshop"],
    );
  }
});

test("LRU line membership and each eviction agree with a last-use timestamp oracle", () => {
  for (const capacity of [1, 2, 3, 4, 8])
    for (const stride of [1, 8])
      for (const offset of [0, 4]) {
        const trace = models["lru-cache"].frames({ capacity, stride, offset });
        assert.equal(trace.length, 33);
        const history = new Map();
        let misses = 0;
        for (let i = 0; i < 32; i++) {
          const index = stride === 1 ? i : 8 * (i % 4) + Math.floor(i / 4);
          const line = Math.floor((4 * index + offset) / 16);
          const before = [...history]
            .sort((a, b) => b[1] - a[1])
            .slice(0, capacity)
            .map(([l]) => l);
          const missing = !before.includes(line);
          if (missing) misses++;
          history.set(line, i);
          const resident = [...history]
            .sort((a, b) => b[1] - a[1])
            .slice(0, capacity)
            .reverse()
            .map(([l]) => l);
          const frame = trace[i + 1];
          assert.deepEqual(
            values(frame.diagrams[1].rows[0]).filter((v) => v !== "空"),
            resident,
          );
          assert.equal(
            metrics(frame)["本步淘汰的行"],
            missing && before.length === capacity ? before.at(-1) : "无",
          );
          assert.equal(metrics(frame)["填充字节"], misses * 16);
          assert.equal(metrics(frame)["命中"], i + 1 - misses);
        }
      }
});

test("top-p retains the smallest ordered prefix including equality and renormalizes its members", () => {
  for (const first of [0.4, 0.5, 0.7])
    for (const temperature of [0.5, 1, 2])
      for (const topP of [0.49, 0.5, 0.75, 0.8, 1]) {
        const original = [first, (8 - Math.round(10 * first)) / 10, 0.2];
        const weights = original.map((v) => Math.exp(Math.log(v) / temperature));
        const total = weights.reduce((s, v) => s + v, 0);
        const order = [0, 1, 2].sort((a, b) => weights[b] - weights[a] || a - b);
        let mass = 0,
          count = 0;
        while (count < 3 && mass < topP - 1e-12)
          mass += weights[order[count++]] / total;
        const frames = models["nucleus-sampling"].frames({ first, temperature, topP });
        assert.equal(frames.length, count + 3);
        const last = frames.at(-1);
        assert.equal(metrics(last)["已选词数"], count);
        for (let i = 0; i < 3; i++) {
          const row = last.diagrams[0].rows[i];
          assert.equal(row.label, "词 " + "ABC"[order[i]]);
          const expected = i < count ? weights[order[i]] / (total * mass) : 0;
          assert.ok(Math.abs(values(row)[3] - expected) <= 0.000051);
        }
        for (let j = 1; j <= count; j++) {
          const f = frames[j + 1];
          assert.equal(metrics(f)["已选词数"], j);
          assert.ok(f.diagrams[0].rows.every((r, i) => i < j || values(r)[2] === "—"));
        }
      }
});

test("timeline states and slack follow both branch lengths, including simultaneous events", () => {
  for (const backward of [2, 4, 5, 6, 8])
    for (const transfer of [1, 3, 4, 6]) {
      const frames = models["critical-path"].frames({ backward, transfer });
      const path1 = 3 + backward + 2,
        path2 = 3 + 2 + transfer + 2;
      const finish = Math.max(path1, path2);
      const expected = [0, 3, 5, 3 + backward, 5 + transfer, finish];
      assert.deepEqual(
        frames.map((f) => metrics(f)["当前时刻（μs）"]),
        [...new Set(expected)].sort((a, b) => a - b),
      );
      const final = metrics(frames.at(-1));
      assert.equal(final["整步时长（μs）"], finish);
      assert.equal(
        final["关键支路"],
        path1 === path2 ? "两支均关键" : path1 > path2 ? "反向计算" : "打包与传输",
      );
      assert.equal(final["反向支路余量（μs）"], finish - path1);
      assert.equal(final["通信支路余量（μs）"], finish - path2);
      for (const frame of frames) {
        const t = metrics(frame)["当前时刻（μs）"];
        for (const row of frame.diagrams[0].rows) {
          const [, start, end, state] = values(row);
          assert.equal(state, t < start ? "未开始" : t < end ? "执行中" : "已完成");
        }
      }
    }
});
