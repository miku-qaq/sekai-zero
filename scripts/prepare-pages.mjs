import { access, cp, mkdir, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";

const client = path.resolve("dist/client");
const publish = path.resolve("dist/pages");
const base = process.env.PAGES_BASE_PATH?.trim().replace(/^\/+|\/+$/g, "") ?? "";
const segments = base ? base.split("/") : [];
if (
  segments.some(
    (segment) =>
      !segment || segment === "." || segment === ".." || /[\\:]/.test(segment),
  )
) {
  throw new Error("Invalid GitHub Pages base path");
}
const routes = path.join(client, ...segments);
await access(path.join(routes, "index.html"));
await rm(publish, { recursive: true, force: true });
await mkdir(publish, { recursive: true });

// Vinext places routes, Flight payloads and public/ beneath the configured
// basePath. 404.html and explicitly emitted Vite assets live at the client root.
// The Pages service already mounts the uploaded files at that basePath.
const internal = new Set([".vite", "vinext-client-entry-manifest.json"]);
async function copyContents(directory, omit) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (!omit.has(entry.name)) {
      await cp(path.join(directory, entry.name), path.join(publish, entry.name), {
        recursive: entry.isDirectory(),
      });
    }
  }
}
if (base) await copyContents(client, new Set([...internal, segments[0]]));
await copyContents(routes, internal);

// Existing bookmarks may use the older route.html export. Retain each document
// at both URLs, including its query-string behavior for filtered galleries.
for (const entry of await readdir(publish, { recursive: true, withFileTypes: true })) {
  if (
    entry.isFile() &&
    entry.name === "index.html" &&
    entry.parentPath !== publish &&
    entry.parentPath !== path.join(publish, "404")
  ) {
    await cp(path.join(entry.parentPath, entry.name), entry.parentPath + ".html");
  }
}

await writeFile(path.join(publish, ".nojekyll"), "", "utf8");
