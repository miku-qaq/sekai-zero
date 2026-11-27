import assert from "node:assert/strict";
import test from "node:test";
import {
  extraMoeSimulations,
  extraMoeLessons,
} from "../lib/infra-simulation-extra-moe.ts";
import { defaults } from "../lib/infra-simulation-model.ts";

function allCases(id) {
  return extraMoeSimulations[id].knobs.reduce(
    (cases, knob) =>
      cases.flatMap((config) => knob.values.map((v) => ({ ...config, [knob.key]: v }))),
    [{}],
  );
}
const metrics = (frame) => Object.fromEntries(frame.metrics);
const values = (row) =>
  row.cells.map((cell) => (typeof cell === "object" ? cell.text : cell));

test("all five models render finite rectangular frames at every supported choice", () => {
  assert.deepEqual(
    Object.keys(extraMoeSimulations).sort(),
    Object.keys(extraMoeLessons).sort(),
  );
  for (const [id, model] of Object.entries(extraMoeSimulations)) {
    for (const config of allCases(id)) {
      const frames = model.frames(config);
      assert.ok(frames.length > 1);
      for (const frame of frames) {
        assert.ok(frame.title && frame.explanation && frame.formula);
        assert.doesNotMatch(JSON.stringify(frame), /undefined|NaN|Infinity/);
        for (const diagram of frame.diagrams) {
          assert.ok(diagram.rows.length > 0 && diagram.columns.length > 0);
          for (const row of diagram.rows)
            assert.equal(row.cells.length, diagram.columns.length);
        }
      }
    }
    assert.ok(model.frames(defaults(model)).length);
  }
});

test("replica and migration break-even is the first strict byte saving, counting initial state", () => {
  const model = extraMoeSimulations["expert-placement"];
  for (const config of allCases("expert-placement")) {
    const { remote, weight, steps } = config;
    const frame = model.frames(config).at(-1);
    const data = frame.diagrams[0].rows.map(values);
    assert.deepEqual(
      data.map((r) => r[2]),
      [(remote * steps) / 128, weight + 2 * weight * steps, 7 * weight + steps * 0.5],
    );
    for (const [index, label] of [
      [1, "复制首次严格省字节"],
      [2, "迁移首次严格省字节"],
    ]) {
      const [startup, perStep] = data[index];
      const breakEven = metrics(frame)[label];
      if (breakEven === "无") assert.ok(perStep >= remote / 128);
      else {
        assert.ok(startup + perStep * breakEven < (remote * breakEven) / 128);
        assert.ok(
          startup + perStep * (breakEven - 1) >= (remote * (breakEven - 1)) / 128,
        );
      }
    }
  }
});

test("BCSR rows index only the owner's columns and cover all logical nonzero elements", () => {
  for (const config of allCases("sparse-blocks")) {
    const { width, block, skew } = config;
    const chunks = Math.ceil(width / block);
    const counts = [3 + skew, 3 - skew, 2, 0];
    const last = extraMoeSimulations["sparse-blocks"].frames(config).at(-1);
    const rows = last.diagrams[0].rows;
    let pointer = 0;
    const owners = [];
    for (const row of rows) {
      const [name, span, indices] = values(row);
      const e = Number(name.slice(1));
      owners.push(e);
      assert.equal(span, pointer + "…" + (pointer + chunks) + "（右开）");
      assert.deepEqual(
        indices.split(", ").map(Number),
        Array.from({ length: chunks }, (_, i) => e * chunks + i),
      );
      pointer += chunks;
    }
    for (let e = 0; e < 4; e++)
      assert.equal(owners.filter((x) => x === e).length, Math.ceil(counts[e] / block));
    const m = metrics(last);
    assert.equal(m["非零块"], pointer);
    assert.equal(m["已分配元素槽"], pointer * block ** 2);
    assert.equal(m["有效元素"], 8 * width);
    assert.equal(m["块内填充"], pointer * block ** 2 - 8 * width);
  }
});

test("weighted combine undoes a bijective pack and matches a direct per-token reference", () => {
  for (const config of allCases("dispatch-combine")) {
    const { top, shift, gate } = config;
    const frames = extraMoeSimulations["dispatch-combine"].frames(config);
    const packed = frames[2].diagrams[0].rows.map(values);
    const original = frames.at(-1).diagrams[0].rows.map(values);
    const actual = values(frames.at(-1).diagrams[1].rows[0]);
    let remote = 0;
    for (let t = 0; t < 4; t++) {
      let sum = 0,
        weightSum = 0;
      for (let j = 0; j < top; j++) {
        const index = t * top + j;
        const [originalIndex, packedIndex] = original[index];
        assert.equal(originalIndex, index);
        assert.equal(packed[packedIndex][0], originalIndex);
        const expert = (t + shift + 2 * j) % 4;
        const weight = top === 1 ? 1 : j === 0 ? gate : 1 - gate;
        sum += weight * (expert + 1) * (t + 1);
        weightSum += weight;
        if (t >> 1 !== expert >> 1) remote++;
      }
      assert.equal(actual[t], sum);
      assert.equal(weightSum, 1);
    }
    assert.equal(new Set(packed.map((r) => r[0])).size, 4 * top);
    assert.equal(metrics(frames.at(-1))["去程远端副本"], remote);
    assert.equal(metrics(frames.at(-1))["回程远端副本"], remote);
  }
});

test("aux loss conserves count/probability and recovers balanced and collapsed closed forms", () => {
  for (const config of allCases("aux-loss")) {
    const { hot, confidence, alpha } = config;
    const last = extraMoeSimulations["aux-loss"].frames(config).at(-1);
    assert.equal(metrics(last)["轮换 Laux"], alpha);
    for (const diagram of last.diagrams) {
      const [counts, f, p] = diagram.rows.map(values);
      assert.equal(
        counts.reduce((a, b) => a + b),
        8,
      );
      for (const probabilities of [f, p])
        assert.ok(Math.abs(probabilities.reduce((a, b) => a + b) - 1) < 3e-6);
    }
    if (hot === 0) assert.equal(metrics(last)["偏斜 Laux"], alpha);
    if (hot === 6)
      assert.ok(Math.abs(metrics(last)["偏斜 Laux"] - 4 * alpha * confidence) < 1e-7);
  }
});

test("expert schedules conserve link and compute work and enforce dispatch → compute → combine", () => {
  for (const config of allCases("expert-overlap")) {
    const { hot, speed, policy } = config;
    const counts = [4, 2, hot];
    const frames = extraMoeSimulations["expert-overlap"].frames(config);
    const expected = counts.reduce(
      (sum, n) => sum + 2 * Math.ceil(n / 4) + Math.ceil(n / speed),
      0,
    );
    const timeline = frames
      .slice(1)
      .map((f) => f.diagrams[0].rows.map((row) => values(row).at(-1)));
    const slots = timeline.length;
    if (policy === 0) assert.equal(slots, expected);
    else assert.ok(slots <= expected);
    for (let e = 0; e < counts.length; e++) {
      const indices = (op) =>
        timeline.flatMap((work, i) => (work.includes(op + e) ? [i] : []));
      const send = indices("发 E"),
        calc = indices("算 E"),
        ret = indices("还 E");
      assert.equal(send.length, Math.ceil(counts[e] / 4));
      assert.equal(calc.length, Math.ceil(counts[e] / speed));
      assert.equal(ret.length, send.length);
      assert.ok(send.at(-1) < calc[0] && calc.at(-1) < ret[0]);
    }
    assert.equal(metrics(frames.at(-1))["已归还副本"], 6 + hot);
    assert.equal(metrics(frames.at(-1))["当前策略总槽"], slots);
  }
});
