import assert from "node:assert/strict";
import test from "node:test";
import { catalog } from "../content/infra/catalog.ts";
import { systemsSimulations, systemsLessons } from "../lib/infra-simulation-systems.ts";

const range = (n) => Array.from({ length: n }, (_, i) => i);
const trace = (id, params) => systemsSimulations[id].frames(params);
const metrics = (f) => Object.fromEntries(f.metrics);
const rows = (f) =>
  f.diagrams[0].rows.map((row) =>
    row.cells.map((c) => (typeof c === "object" ? c.text : c)),
  );

test("all systems models render every legal configuration with valid published-course targets", () => {
  assert.deepEqual(
    Object.keys(systemsSimulations).sort(),
    Object.keys(systemsLessons).sort(),
  );
  const lessons = new Set(catalog.map((lesson) => lesson.id));
  for (const [id, model] of Object.entries(systemsSimulations)) {
    assert.ok(lessons.has(systemsLessons[id]), id);
    assert.equal(new URL(model.source[1]).protocol, "https:");
    const cases = model.knobs.reduce(
      (configs, knob) =>
        configs.flatMap((c) => knob.values.map((v) => ({ ...c, [knob.key]: v }))),
      [{}],
    );
    for (const params of cases) {
      const frames = model.frames(params);
      assert.ok(frames.length > 1, id);
      for (const f of frames) {
        assert.ok(
          f.title &&
            f.formula &&
            f.explanation &&
            f.metrics.length &&
            f.diagrams.length,
          id,
        );
        for (const d of f.diagrams)
          for (const row of d.rows)
            assert.equal(row.cells.length, d.columns.length, id);
        assert.doesNotMatch(JSON.stringify(f), /undefined|NaN|Infinity/);
      }
    }
  }
});

test("interleaved schedules are legal microbatch DAG executions with strict local 1F1B and correct ownership", () => {
  for (const ranks of [2, 3, 4])
    for (const virtual of [2, 3])
      for (const rounds of [1, 2]) {
        const m = ranks * rounds,
          stages = ranks * virtual,
          n = m * virtual;
        const frames = trace("interleaved-1f1b", { ranks, virtual, rounds });
        const seen = new Set(),
          directions = range(ranks).map(() => "");
        const resident = Array(ranks).fill(0);
        for (const f of frames) {
          const batch = [];
          rows(f).forEach(([dir, s, b, live], rank) => {
            if (dir === "空闲") {
              assert.equal(resident[rank], live);
              return;
            }
            assert.equal(s % ranks, rank);
            assert.ok(b >= 0 && b < m && s >= 0 && s < stages);
            if (dir === "F" && s > 0)
              assert.ok(
                seen.has("F/" + (s - 1) + "/" + b),
                "upstream forward incomplete",
              );
            if (dir === "B") {
              assert.ok(seen.has("F/" + s + "/" + b), "local activation unavailable");
              if (s < stages - 1)
                assert.ok(
                  seen.has("B/" + (s + 1) + "/" + b),
                  "downstream gradient unavailable",
                );
            }
            const key = [dir, s, b].join("/");
            assert.ok(!seen.has(key), "duplicate chunk");
            directions[rank] += dir;
            resident[rank] += dir === "F" ? 1 : -1;
            assert.equal(resident[rank], live);
            assert.ok(live >= 0);
            batch.push(key);
          });
          for (const key of batch) seen.add(key);
          assert.equal(metrics(f)["累计完成阶段操作"], seen.size);
        }
        for (const rank of range(ranks)) {
          const warm = Math.min(n, (virtual - 1) * ranks + 2 * (ranks - 1 - rank));
          assert.equal(
            directions[rank],
            "F".repeat(warm) + "FB".repeat(n - warm) + "B".repeat(warm),
          );
          assert.equal(resident[rank], 0);
        }
        assert.equal(seen.size, 2 * m * stages);
        assert.equal(metrics(frames.at(-1))["累计阶段间传递"], 2 * m * (stages - 1));
      }
});

test("CPU/GPU comparison enforces issue width, chain dependencies, latency, completed work and endpoint timing", () => {
  const ids = (text) => (text === "—" ? [] : text.split(", ").map(Number));
  for (const requests of [4, 8, 16])
    for (const chains of [1, 2, 4, 8]) {
      const timeline = trace("latency-throughput", { requests, chains });
      for (const [device, width, latency] of [
        [0, 1, 2],
        [1, 4, 4],
      ]) {
        const starts = new Map(),
          ends = new Map();
        for (const [t, f] of timeline.entries()) {
          const [sent, completed, inFlight, total] = rows(f)[device];
          for (const id of ids(completed)) {
            assert.ok(!ends.has(id));
            assert.equal(starts.get(id) + latency, t);
            ends.set(id, t);
          }
          const batch = ids(sent);
          assert.ok(batch.length <= width);
          for (const id of batch) {
            assert.ok(!starts.has(id));
            if (id >= chains) assert.ok(ends.has(id - chains));
            starts.set(id, t);
          }
          assert.equal(inFlight, starts.size - ends.size);
          assert.equal(total, ends.size);
          const stillReady = range(requests).some(
            (id) => !starts.has(id) && (id < chains || ends.has(id - chains)),
          );
          assert.ok(
            !stillReady || batch.length === width,
            "idle issue slot with ready work",
          );
        }
        assert.equal(ends.size, requests);
        assert.equal(Math.min(...ends.values()), latency);
        const finish = Math.max(...ends.values());
        if (chains === 1) assert.equal(finish, requests * latency);
        if (chains >= requests)
          assert.equal(finish, Math.ceil(requests / width) - 1 + latency);
        const f = timeline.at(-1);
        assert.equal(
          metrics(f)[device === 0 ? "CPU 整批完成时刻" : "GPU 整批完成时刻"],
          finish,
        );
        assert.equal(rows(f)[device][5], Number((requests / finish).toFixed(3)));
      }
    }
});

test("cache levels match independent LRU stack-distance predictions at each request", () => {
  const accesses = [
    [0, 0],
    [0, 4],
    [1, 8],
    [0, 32],
    [1, 64],
    [0, 96],
    [0, 0],
    [1, 36],
    [1, 68],
    [0, 12],
  ];
  const hit = (history, key, capacity) => {
    const index = history.lastIndexOf(key);
    return index >= 0 && new Set(history.slice(index + 1)).size < capacity;
  };
  for (const l1 of [0, 1, 2, 4])
    for (const l2 of [1, 2, 4]) {
      const frames = trace("cache-hierarchy", { l1, l2 });
      const history = [[], []],
        shared = [];
      let dramBytes = 0;
      for (const [i, [sm, address]] of accesses.entries()) {
        const sector = Math.floor(address / 32);
        let path = "L1 命中";
        if (!hit(history[sm], sector, l1)) {
          if (hit(shared, sector, l2)) path = "L2 命中";
          else {
            path = "DRAM 取回";
            dramBytes += 32;
          }
          shared.push(sector);
        }
        history[sm].push(sector);
        const m = metrics(frames[i + 1]);
        assert.equal(m["本次服务来源"], path);
        assert.equal(m["累计逻辑读取 B"], (i + 1) * 4);
        assert.equal(m["L2 向 SM 累计返回 B"], shared.length * 32);
        assert.equal(m["DRAM 向 L2 累计返回 B"], dramBytes);
      }
    }
});

test("two-rail congestion respects per-rail bandwidth, payload conservation and simultaneous-start bounds", () => {
  for (const split of [0, 1])
    for (const size of [4, 8])
      for (const delay of [0, 1, 3]) {
        const frames = trace("rail-congestion", { split, size, delay });
        const sent = [0, 0];
        for (const [t, f] of frames.entries()) {
          const traffic = [0, 0];
          const states = rows(f);
          assert.equal(metrics(f)["全组累计发送 KiB"], sent[0] + sent[1]);
          for (const [i, [rail, start, left, service, end]] of states.entries()) {
            assert.equal(left, size - sent[i]);
            assert.ok(service >= 0 && service <= left);
            if (start > t) assert.equal(service, 0);
            if (end !== "—") assert.ok(end <= t && left === 0);
            traffic[rail] += service;
            sent[i] += service;
          }
          for (const load of traffic) assert.ok(load <= 2);
        }
        assert.deepEqual(sent, [size, size]);
        if (split) assert.equal(frames.length - 1, size / 2 + delay);
        if (!split && delay === 0) assert.equal(frames.length - 1, size);
        assert.equal(metrics(frames.at(-1))["已完成流数"], 2);
      }
});
