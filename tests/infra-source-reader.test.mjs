import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { lessons } from "../content/infra/catalog.ts";
import { sourceAudit } from "../content/infra/audit-source.ts";
import { chaptersByKey, projects } from "../content/infra/books/library.ts";
import { sourceRoutes } from "../content/infra/books/source-routes.ts";
import { sourceTrails } from "../content/infra/source-trails.ts";
import { renderSourceBook, sourceBookArchive } from "../scripts/infra-source-book.mjs";

test("source trails have fixed file identities, ordered annotations and valid curriculum edges", () => {
  assert.deepEqual(
    sourceTrails.map((t) => t.id),
    ["ddp-reducer", "nccl-ring", "megatron-dispatch", "cutlass-mainloop"],
  );
  for (const trail of sourceTrails) {
    assert.match(trail.commit, /^[0-9a-f]{40}$/);
    for (const id of trail.lessons)
      assert.ok(
        lessons.some((l) => l.id === id),
        id,
      );
    assert.deepEqual(
      new Set(trail.steps.map((s) => s.file)),
      new Set(Object.keys(trail.files)),
    );
    for (const digest of Object.values(trail.files))
      assert.match(digest, /^[0-9a-f]{64}$/);
    for (const step of trail.steps) {
      assert.ok(step.lines.length >= 2);
      assert.ok(step.flow.length === 3 && step.flow.every(Boolean));
      const numbers = step.lines.map((l) => l.number);
      assert.deepEqual(
        numbers,
        [...new Set(numbers)].sort((a, b) => a - b),
      );
      assert.ok(
        step.lines.every(
          (l) => Number.isInteger(l.number) && l.number > 0 && l.code && l.note,
        ),
      );
    }
  }
});

test("source review records match their modules and preserve distinct technical checks", () => {
  const reviewed = lessons.filter((l) => ["03", "04", "10", "11"].includes(l.module));
  assert.deepEqual(
    new Set(Object.keys(sourceAudit)),
    new Set(reviewed.map((l) => l.id)),
  );
  const rows = Object.values(sourceAudit);
  assert.equal(new Set(rows.map((r) => r.check)).size, rows.length);
  assert.equal(new Set(rows.map((r) => r.boundary)).size, rows.length);
  for (const r of rows) {
    assert.equal(new URL(r.source).protocol, "https:");
    assert.ok(r.concepts.length >= 3 && r.standardTitle.length > 4);
  }
});

test("offline reader reproduces from shared trail data and includes its local licenses", async () => {
  const book = await readFile(
    new URL("../public/infra-source/reader.html", import.meta.url),
    "utf8",
  );
  assert.equal(book, await renderSourceBook());
  assert.doesNotMatch(book, /<(script|link|img|iframe)\b/i);
  const ids = new Set([...book.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
  for (const [, target] of book.matchAll(/href="#([^"]+)"/g))
    assert.ok(ids.has(target), target);
  for (const t of sourceTrails) {
    assert.ok(ids.has(t.id));
    const license = await readFile(
      new URL("../public/infra-source/" + t.id + "-license.txt", import.meta.url),
      "utf8",
    );
    assert.ok(license.includes(t.commit) && /redistribution/i.test(license));
    for (const [i, s] of t.steps.entries()) {
      assert.ok(ids.has(t.id + "-step-" + (i + 1)));
      for (const row of s.lines)
        assert.ok(book.includes(t.commit + "/" + s.file + "#L" + row.number));
    }
  }
});

test("the offline book keeps seven distinct textbook routes and exactly the three published source bundles", async () => {
  assert.equal(new Set(sourceRoutes.map((r) => r.id)).size, 7);
  assert.deepEqual(
    new Set(sourceRoutes.map((r) => r.trail).filter(Boolean)),
    new Set(sourceTrails.map((t) => t.id)),
  );
  const offline = await readFile(
    new URL("../public/infra-source/reader.html", import.meta.url),
    "utf8",
  );
  for (const route of sourceRoutes) {
    const { chapter } = chaptersByKey.get(route.chapterKey);
    assert.ok(offline.includes(`id="route-${route.id}"`));
    for (const h of chapter.sections) assert.ok(offline.includes(h.title), h.title);
    assert.ok(offline.includes(route.change.slice(0, 14)), route.id);
    assert.ok(offline.includes(route.check.slice(0, 12)), route.id);
    for (const source of chapter.sources) {
      assert.ok(offline.includes(source.url.replaceAll("&", "&amp;")), source.url);
    }
  }
  const bundles = [
    ...offline.matchAll(
      /download="([^"]+\.zip)"\s+href="data:application\/zip;base64,([A-Za-z0-9+/=]+)"/g,
    ),
  ];
  assert.equal(bundles.length, projects.length);
  for (const [, name, data] of bundles) {
    assert.ok(projects.some((p) => name === p.id + ".zip"));
    const published = await readFile(
      new URL("../public/infra-projects/" + name, import.meta.url),
    );
    assert.deepEqual(Buffer.from(data, "base64"), published, name);
  }
});

test("the downloadable ZIP is deterministic and contains only the original HTML bytes", async () => {
  const textPath = new URL("../public/infra-source/reader.html", import.meta.url);
  const [html, zip] = await Promise.all([
    readFile(textPath),
    readFile(new URL("reader.zip", textPath)),
  ]);
  assert.deepEqual(await sourceBookArchive("pack", html), zip);
  assert.deepEqual(await sourceBookArchive("unpack", zip), html);
});

test("the worked examples reconcile gradient order, ring bytes, MoE ownership and GEMM epilogue", () => {
  const [ddp, ring, moe, gemm] = sourceTrails;
  const localGrads = [
    [2, 4, 6],
    [8, 10, 12],
  ];
  const mean = localGrads[0].map((_, i) =>
    localGrads.reduce((sum, grad) => sum + grad[i] / localGrads.length, 0),
  );
  assert.ok(
    ddp.steps
      .at(-1)
      .flow.join(" ")
      .includes("[" + mean.join(",") + "]"),
  );

  const locals = [Array(8).fill(1), Array(8).fill(10)];
  const width = locals[0].length / 2;
  const finished = locals.map((values, rank) =>
    values
      .slice(rank * width, (rank + 1) * width)
      .map((value, i) => value + locals[1 - rank][rank * width + i]),
  );
  assert.deepEqual(finished.flat(), Array(8).fill(11));
  const sentBytes = width * Float32Array.BYTES_PER_ELEMENT * 2;
  assert.ok(ring.answer.includes(sentBytes + " B"));
  assert.ok(ring.steps.at(-1).flow.join(" ").includes("[11]×8"));

  const inputs = [
      [1, 2],
      [3, 4],
    ],
    routes = [
      [1, 1],
      [0, 1],
    ];
  const outputs = inputs.map((row) => new Array(row.length));
  for (const [expert, scale] of [10, 100].entries()) {
    inputs.forEach((row, rank) =>
      row.forEach((v, i) => {
        if (routes[rank][i] === expert) outputs[rank][i] = v * scale;
      }),
    );
  }
  const finalMoE = moe.steps.at(-1).flow.join(" ");
  for (const row of outputs) assert.ok(finalMoE.includes("[" + row.join(",") + "]"));

  const partial = [
    [1, 2, 3, 4],
    [5, 6, 7, 8],
  ].map((row) => row.reduce((a, b) => a + b, 0));
  const once = 2 * (partial[0] + partial[1]) + 10,
    twice = partial.reduce((sum, k) => sum + 2 * k + 10, 0);
  assert.ok(gemm.answer.includes("=" + once) && gemm.answer.includes("=" + twice));
});
