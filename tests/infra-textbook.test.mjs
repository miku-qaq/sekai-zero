import assert from "node:assert/strict";
import test from "node:test";
import { lessons } from "../content/infra/catalog.ts";
import { reviews } from "../content/infra/reviews.ts";
import { systemsAudit } from "../content/infra/audit-systems.ts";
import { sourceAudit } from "../content/infra/audit-source.ts";
import { learningAudit } from "../content/infra/audit-learning.ts";
import { courseEvidence, courseTraces } from "../content/infra/course-evidence.ts";
import {
  volumes,
  researchPath,
  textbookEntries,
  volumeFor,
} from "../content/infra/textbook.ts";
import { sourceTrails } from "../content/infra/source-trails.ts";

test("each textbook chapter has one editorial record and one searchable volume", () => {
  const ids = lessons.map((l) => l.id).sort();
  assert.deepEqual(
    [systemsAudit, sourceAudit, learningAudit].flatMap(Object.keys).sort(),
    ids,
  );
  assert.deepEqual(textbookEntries.map((row) => row.id).sort(), ids);
  assert.equal(
    new Set(Object.values(reviews).map((r) => r.standardTitle)).size,
    ids.length,
  );
  for (const l of lessons) {
    const r = reviews[l.id];
    assert.ok(r.check.length > 15 && r.boundary.length > 10, l.id);
    assert.ok(
      r.concepts.length >= 2 && new Set(r.concepts).size === r.concepts.length,
      l.id,
    );
    assert.equal(new URL(r.source).protocol, "https:");
    assert.ok(volumes.includes(volumeFor(l.id, l.module)));
  }
});

test("training route includes the transitive prerequisites before their consumers", () => {
  const positions = new Map(researchPath.map((id, i) => [id, i]));
  assert.equal(positions.size, researchPath.length);
  for (const id of researchPath) {
    for (const prerequisite of lessons.find((l) => l.id === id).prerequisites) {
      assert.ok(
        positions.has(prerequisite) && positions.get(prerequisite) < positions.get(id),
        id + " / " + prerequisite,
      );
    }
  }
  for (const v of volumes.filter((v) => v.id !== "serving")) {
    for (const id of v.core) assert.ok(positions.has(id));
  }
  for (const id of [...courseEvidence.keys(), ...Object.keys(courseTraces)])
    assert.ok(
      lessons.some((l) => l.id === id),
      id,
    );
  for (const [id] of Object.values(courseTraces))
    assert.ok(
      sourceTrails.some((t) => t.id === id),
      id,
    );
});
