import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { resolve } from "node:path";
import { build, normalizePath } from "vite";
import { infraSearchIndex } from "../build/infra-search-index.ts";
import { manuscriptSearch } from "../content/infra/books/library.ts";
import { results } from "../content/infra/catalog.ts";
import { activities } from "../content/infra/interactives.ts";

test("the client build emits one content-addressed search index without inlining curriculum data", async () => {
  const entryId = normalizePath(resolve("test-search-entry.js"));
  const { output } = await build({
    configFile: false,
    publicDir: false,
    logLevel: "silent",
    plugins: [
      infraSearchIndex(),
      {
        name: "test-search-entry",
        resolveId(id) {
          if (normalizePath(id) === entryId) return "\0test:search";
        },
        load(id) {
          if (id === "\0test:search")
            return "export default __INFRA_SEARCH_INDEX_PATH__";
        },
      },
    ],
    build: {
      write: false,
      lib: { entry: entryId, formats: ["es"], fileName: () => "search.js" },
    },
  }).then((result) => (Array.isArray(result) ? result[0] : result));

  const assets = output.filter((entry) => entry.type === "asset");
  assert.equal(assets.length, 1);
  const asset = assets[0];
  const hash = createHash("sha256").update(asset.source).digest("hex").slice(0, 16);
  assert.equal(asset.fileName, "infra-search-" + hash + ".json");
  const entry = output.find((file) => file.isEntry);
  assert.ok(entry.code.includes("/" + asset.fileName));
  assert.ok(!entry.code.includes(results[0].title));

  const index = JSON.parse(asset.source);
  const models = index.filter((item) => item.kind === "模拟器");
  assert.deepEqual(
    index.filter((item) => item.kind !== "模拟器"),
    [...results, ...manuscriptSearch],
  );
  assert.deepEqual(
    models.map((item) => item.path),
    activities.map((activity) => activity.path),
  );
  assert.ok(models.every((item, i) => item.context.includes(activities[i].id)));
});
