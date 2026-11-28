import assert from "node:assert/strict";
import { access, readFile, readdir } from "node:fs/promises";
import test from "node:test";
import { lessons, results } from "../content/infra/catalog.ts";
import { activities } from "../content/infra/interactives.ts";
import { modules } from "../content/infra/modules.ts";
import { learningPaths } from "../content/infra/learning-paths.ts";
import { predictions } from "../content/infra/predictions.ts";
import { readingMap } from "../content/infra/reading-map.ts";
import { papers } from "../content/infra/papers.ts";
import { research } from "../content/infra/research.ts";
import { terms } from "../content/infra/terms.ts";
import { simulations } from "../lib/infra-simulation.ts";
import {
  blankRecord,
  decodeProgress,
  emptyProgress,
  loadNotebook,
  writeNotebook,
} from "../lib/infra-progress.ts";

test("curriculum metadata, dependency graph and resource edges resolve", async () => {
  const ids = new Map(lessons.map((l) => [l.id, l])),
    paperIds = new Set(papers.map((p) => p.id));
  assert.equal(ids.size, lessons.length);
  assert.equal(paperIds.size, papers.length);
  assert.deepEqual(
    modules.map((m) => m.id),
    Array.from({ length: 15 }, (_, i) => String(i).padStart(2, "0")),
  );
  const done = new Set(),
    path = new Set(),
    passages = new Set(),
    labs = [];
  function visit(id) {
    if (done.has(id)) return;
    assert.ok(!path.has(id), "prerequisite cycle through " + id);
    path.add(id);
    const l = ids.get(id);
    assert.ok(l, "unknown lesson " + id);
    l.prerequisites.forEach(visit);
    path.delete(id);
    done.add(id);
  }
  const notebook = await readFile(
    new URL("../content/distributed-study.ts", import.meta.url),
    "utf8",
  );
  for (const l of lessons) {
    visit(l.id);
    assert.ok(modules.some((m) => m.id === l.module));
    assert.ok(
      l.title &&
        l.english &&
        l.summary &&
        l.minutes > 0 &&
        l.version &&
        l.goals.length &&
        l.mentor &&
        l.exercise.answer,
    );
    assert.match(l.updated, /^\d{4}-\d\d-\d\d$/);
    assert.ok(l.references.length);
    for (const r of l.references) assert.equal(new URL(r.url).protocol, "https:");
    for (const p of l.papers ?? []) assert.ok(paperIds.has(p), p);
    if (l.simulator) assert.ok(simulations[l.simulator], l.simulator);
    for (const note of l.notes ?? [])
      assert.ok(notebook.includes('id: "' + note.anchor + '"'), note.anchor);
    assert.deepEqual(
      new Set(l.sections.map((s) => s.depth)),
      new Set(["L1", "L2", "L3"]),
    );
    for (const section of l.sections) {
      for (const para of section.paragraphs) {
        assert.ok(
          para.trim() && !passages.has(para),
          l.id + " duplicate or empty paragraph",
        );
        passages.add(para);
      }
      if (section.table)
        for (const row of section.table.rows)
          assert.equal(row.length, section.table.headings.length, l.id);
    }
    if (l.lab) {
      assert.match(l.lab.file, /^[a-z0-9-]+\.(?:cu|cpp|py|sh)$/);
      labs.push(l.lab.file);
      await access(new URL("../public/infra-labs/" + l.lab.file, import.meta.url));
      assert.ok(
        l.lab.command &&
          l.lab.check &&
          l.lab.status &&
          l.lab.benchmark &&
          l.lab.environment,
      );
    }
  }
  const files = (
    await readdir(new URL("../public/infra-labs/", import.meta.url), {
      withFileTypes: true,
    })
  )
    .filter((f) => f.isFile() && !f.name.startsWith("."))
    .map((f) => f.name);
  assert.deepEqual(
    new Set(files),
    new Set(labs),
    "every downloadable file is reachable",
  );
  for (const p of papers) {
    assert.ok(ids.has(p.lesson));
    for (const other of p.related) assert.ok(other !== p.id && paperIds.has(other));
  }
  for (const question of research) assert.ok(paperIds.has(question.paper));
  for (const term of terms) assert.ok(ids.has(term.lesson));
  assert.equal(new Set(terms.map((t) => t.id)).size, terms.length);
  assert.equal(activities.length, Object.keys(simulations).length);
  for (const a of activities)
    assert.ok(ids.has(a.lesson) && a.path.endsWith(a.id + "/"));
  assert.equal(new Set(results.map((r) => r.kind + r.path)).size, results.length);
});

test("guided routes, self-checks and the reference reading map resolve to different original lessons", () => {
  const ids = new Set(lessons.map((l) => l.id));
  const sources = new Set();
  for (const group of readingMap) {
    for (const { source, topic, courses } of group.entries) {
      assert.equal(new URL(source).hostname, "caomaolufei.github.io");
      assert.ok(topic && courses.length && !sources.has(source), source);
      sources.add(source);
      for (const id of courses) assert.ok(ids.has(id), id);
    }
  }
  assert.equal(sources.size, 102, "reference snapshot on 2026-11-28");
  assert.equal(
    new Set(learningPaths.map((route) => route.id)).size,
    learningPaths.length,
  );
  for (const route of learningPaths) {
    assert.equal(new Set(route.courses).size, route.courses.length);
    for (const id of route.courses) assert.ok(ids.has(id), id);
  }
  for (const quiz of predictions) {
    assert.ok(ids.has(quiz.lesson), quiz.lesson);
    assert.ok(
      Number.isInteger(quiz.answer) &&
        quiz.answer >= 0 &&
        quiz.answer < quiz.options.length,
    );
    assert.ok(quiz.explanation && new Set(quiz.options).size === quiz.options.length);
  }
});

test("progress imports validate before changing records and keep skills independent", () => {
  const s = emptyProgress();
  s.courses.pointers = { ...blankRecord, reading: "read", review: true };
  s.papers.lina = "learning";
  assert.deepEqual(decodeProgress(JSON.stringify(s)), s);
  for (const raw of [
    "{}",
    "null",
    '{"version":2,"courses":{},"papers":{}}',
    '{"version":1,"courses":{},"papers":{"constructor":"read"}}',
    JSON.stringify({ ...s, courses: { x: { ...blankRecord, lab: "true" } } }),
    JSON.stringify({ ...s, papers: { x: "mastered" } }),
    " ".repeat(500001),
  ])
    assert.throws(() => decodeProgress(raw));
});

function notebookStorage(initial = [], quota = Infinity) {
  const values = new Map(initial);
  return {
    get length() {
      return values.size;
    },
    key(index) {
      return [...values.keys()][index] ?? null;
    },
    getItem(key) {
      return values.get(key) ?? null;
    },
    setItem(key, value) {
      const next = new Map(values).set(key, value);
      const size = [...next].reduce((n, [k, v]) => n + k.length + v.length, 0);
      if (size > quota) throw new DOMException("Quota exceeded", "QuotaExceededError");
      values.set(key, value);
    },
    entries() {
      return [...values];
    },
  };
}

const legacyNotebookKey = "sekai-infra.v1.notebook";

test("legacy v1 notebook remains readable and field edits preserve its other courses and papers", () => {
  const legacy = {
    version: 1,
    courses: {
      pointers: { ...blankRecord, reading: "read", exercise: true },
      gemm: { ...blankRecord, reading: "learning", review: true },
    },
    papers: { lina: "learning" },
  };
  const storage = notebookStorage([
    [legacyNotebookKey, JSON.stringify(legacy)],
    ["sekai-theme", "dark"],
  ]);
  assert.deepEqual(loadNotebook(storage), { data: legacy, order: 0 });
  writeNotebook(storage, { kind: "course", id: "pointers", field: "lab", value: true });
  writeNotebook(storage, { kind: "paper", id: "switch", value: "read" });
  assert.deepEqual(loadNotebook(notebookStorage(storage.entries())), {
    data: {
      version: 1,
      courses: {
        ...legacy.courses,
        pointers: { ...legacy.courses.pointers, lab: true },
      },
      papers: { ...legacy.papers, switch: "read" },
    },
    order: 2,
  });
  assert.equal(storage.getItem("sekai-theme"), "dark");
});

test("concurrent field writes from the same revision survive both commit orders", () => {
  // All tabs see the same initial storage until they hand their setItem to
  // the browser. Commit their independently produced writes in both orders.
  const pending = [];
  const edits = [
    { kind: "course", id: "gemm", field: "lab", value: true },
    { kind: "course", id: "gemm", field: "reading", value: "learning" },
    { kind: "course", id: "pointers", field: "review", value: true },
    { kind: "paper", id: "lina", value: "read" },
  ];
  for (const edit of edits) {
    const tab = notebookStorage();
    tab.setItem = (key, value) => pending.push([key, value]);
    writeNotebook(tab, edit);
  }
  for (const commits of [pending, [...pending].reverse()]) {
    const shared = notebookStorage();
    for (const [key, value] of commits) shared.setItem(key, value);
    assert.deepEqual(loadNotebook(shared), {
      order: 1,
      data: {
        version: 1,
        courses: {
          gemm: { ...blankRecord, reading: "learning", lab: true },
          pointers: { ...blankRecord, review: true },
        },
        papers: { lina: "read" },
      },
    });
  }
});

test("equal-revision imports merge with each other while an explicit uncheck wins the tie", () => {
  const initial = [
    [
      legacyNotebookKey,
      JSON.stringify({
        version: 1,
        courses: { gemm: { ...blankRecord, review: true } },
        papers: {},
      }),
    ],
  ];
  const edits = [
    {
      kind: "import",
      value: {
        version: 1,
        courses: { gemm: { ...blankRecord, review: true, lab: true } },
        papers: { lina: "learning" },
      },
    },
    {
      kind: "import",
      value: {
        version: 1,
        courses: { gemm: { ...blankRecord, exercise: true } },
        papers: { lina: "read", switch: "learning" },
      },
    },
    { kind: "course", id: "gemm", field: "review", value: false },
  ];
  const pending = [];
  for (const edit of edits) {
    const tab = notebookStorage(initial);
    tab.setItem = (key, value) => pending.push([key, value]);
    writeNotebook(tab, edit);
  }
  for (const commits of [pending, [...pending].reverse()]) {
    const shared = notebookStorage([...initial, ...commits]);
    assert.deepEqual(loadNotebook(shared), {
      order: 1,
      data: {
        version: 1,
        courses: { gemm: { ...blankRecord, review: false, lab: true, exercise: true } },
        papers: { lina: "read", switch: "learning" },
      },
    });
  }
});

test("a quota failure rejects a multi-course import atomically and leaves later writes possible", () => {
  const legacy = {
    version: 1,
    courses: { pointers: { ...blankRecord, lab: true } },
    papers: { lina: "read" },
  };
  const initial = [[legacyNotebookKey, JSON.stringify(legacy)]];
  const storage = notebookStorage(initial, 1200);
  const backup = {
    version: 1,
    courses: Object.fromEntries(
      Array.from({ length: 60 }, (_, i) => [
        "lesson-" + i,
        { ...blankRecord, reading: "learning", review: true },
      ]),
    ),
    papers: { switch: "learning" },
  };
  const edit = { kind: "import", value: decodeProgress(JSON.stringify(backup)) };
  assert.throws(() => writeNotebook(storage, edit), { name: "QuotaExceededError" });
  assert.deepEqual(storage.entries(), initial);
  assert.deepEqual(loadNotebook(storage), { data: legacy, order: 0 });
  writeNotebook(storage, {
    kind: "course",
    id: "pointers",
    field: "exercise",
    value: true,
  });
  assert.deepEqual(loadNotebook(storage).data.courses.pointers, {
    ...legacy.courses.pointers,
    exercise: true,
  });
});

test("reimporting an unchanged backup adds no entry and later manual resets survive a reload", () => {
  const storage = notebookStorage();
  writeNotebook(storage, {
    kind: "course",
    id: "gemm",
    field: "reading",
    value: "read",
  });
  writeNotebook(storage, {
    kind: "course",
    id: "gemm",
    field: "mastered",
    value: true,
  });
  const backup = {
    version: 1,
    courses: {
      gemm: {
        ...blankRecord,
        reading: "learning",
        exercise: true,
        lab: true,
        review: true,
      },
    },
    papers: { lina: "read" },
  };
  writeNotebook(storage, { kind: "import", value: backup });
  const merged = loadNotebook(storage);
  assert.deepEqual(merged.data.courses.gemm, {
    ...blankRecord,
    reading: "read",
    exercise: true,
    lab: true,
    mastered: true,
    review: true,
  });
  const saved = storage.entries();
  writeNotebook(storage, { kind: "import", value: backup });
  assert.deepEqual(storage.entries(), saved);
  assert.deepEqual(loadNotebook(storage), merged);

  writeNotebook(storage, { kind: "course", id: "gemm", field: "review", value: false });
  writeNotebook(storage, {
    kind: "course",
    id: "gemm",
    field: "reading",
    value: "new",
  });
  writeNotebook(storage, { kind: "paper", id: "lina", value: "new" });
  assert.deepEqual(loadNotebook(notebookStorage(storage.entries())).data, {
    version: 1,
    courses: { gemm: { ...blankRecord, exercise: true, lab: true, mastered: true } },
    papers: { lina: "new" },
  });
});
