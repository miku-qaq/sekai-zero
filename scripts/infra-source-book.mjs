import { execFile } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";
import prettier from "prettier";

const book = new URL("../public/infra-source/reader.html", import.meta.url);
const flowLabels = ["输入状态", "当前操作", "输出状态"];

function html(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function stepMarkup(trail, step, index) {
  const upstream = `https://github.com/${trail.repo}/blob/${trail.commit}/${step.file}#L`;
  const lines = step.lines.map(
    (line) => `
    <dt><a href="${upstream}${line.number}">L${line.number}</a> <code>${html(line.code)}</code></dt>
    <dd>${html(line.note)}</dd>`,
  );
  const flow = step.flow.map(
    (value, i) => `<li><small>${flowLabels[i]}</small>${html(value)}</li>`,
  );
  return `<section id="${trail.id}-step-${index + 1}">
    <h3>${index + 1}. ${html(step.name)}</h3>
    <code class="file">${html(step.file)}</code>
    <dl>${lines.join("")}</dl>
    <p>${html(step.explain)}</p>
    <ol class="flow" aria-label="本步数据流">${flow.join("")}</ol>
    <p><strong>适用条件</strong> ${html(step.edge)}</p>
  </section>`;
}

async function trailMarkup(trail) {
  const license = await readFile(new URL(trail.id + "-license.txt", book), "utf8");
  const nav = trail.steps.map(
    (step, i) => `<li><a href="#${trail.id}-step-${i + 1}">${html(step.name)}</a></li>`,
  );
  const trace = `<table><caption>算例全程</caption><thead><tr>${trail.trace.headings.map((h) => `<th scope="col">${html(h)}</th>`).join("")}</tr></thead>
  <tbody>${trail.trace.rows.map(([event, ...states]) => `<tr><th scope="row">${html(event)}</th>${states.map((s) => `<td>${html(s)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  const steps = trail.steps.map((step, i) => stepMarkup(trail, step, i));
  return `<article id="${trail.id}" class="excerpt">
    <h2>${html(trail.title)}</h2>
    <p><a href="https://github.com/${trail.repo}/tree/${trail.commit}">${html(trail.repo)} · ${html(trail.revision)} · ${trail.commit}</a></p>
    <p>${html(trail.description)}</p>
    <aside><strong>跟踪输入</strong> ${html(trail.setup)}</aside>
    <nav aria-label="本项目调用链"><ol>${nav.join("")}</ol></nav>
    ${steps.join("")}
    ${trace}
    <h3>走完这条链，再检验一次</h3><p>${html(trail.challenge)}</p>
    <details><summary>核对推导</summary><p>${html(trail.answer)}</p></details>
    <details><summary>版权与许可 · ${html(trail.license)}</summary><pre>${html(license)}</pre></details>
    <p><a href="#projects">回到项目目录 ↑</a></p>
  </article>`;
}

function sectionMarkup(section) {
  const paragraphs = section.paragraphs.map((p) => `<p>${html(p)}</p>`).join("");
  const formula = section.formula
    ? `<p class="formula">${html(section.formula)}</p>`
    : "";
  const code = section.code
    ? `<pre><code>${html(section.code.source)}</code></pre>`
    : "";
  const table = section.table;
  const tabular = table
    ? `<table><thead><tr>${table.headings.map((h) => `<th scope="col">${html(h)}</th>`).join("")}</tr></thead><tbody>${table.rows.map((row) => `<tr>${row.map((v) => `<td>${html(v)}</td>`).join("")}</tr>`).join("")}</tbody></table>`
    : "";
  return `<section><h3>${html(section.title)}</h3>${paragraphs}${formula}${code}${tabular}</section>`;
}

function chapterMarkup(route, chapter, project) {
  const sources = chapter.sources.map(
    (ref) => `<li><a href="${html(ref.url)}">${html(ref.title)}</a></li>`,
  );
  const excerpt = route.trail
    ? `<p><a href="#${route.trail}">继续读本项目的逐行源码摘读、算例与许可</a></p>`
    : "";
  return `<article class="route" id="route-${route.id}">
    <h2>${html(route.name)} · ${html(chapter.title)}</h2><p>${html(chapter.lead)}</p>
    <p><strong>本章内容</strong> ${chapter.concepts.map(html).join("、")}</p>
    ${chapter.sections.map(sectionMarkup).join("")}
    <h3>总结与推演</h3><p>${html(chapter.summary)}</p>
    <p>${html(chapter.exercise.question)}</p><details><summary>核对答案</summary><p>${html(chapter.exercise.answer)}</p></details>
    <h3>动手验证</h3><p>${html(chapter.task)}</p>
    <h3>源码修改与验证</h3><p>${html(route.change)}</p><details><summary>核对修改结果</summary><p>${html(route.check)}</p></details>
    <p><a href="#project-${html(project)}">取得本章配套工程与源码</a></p>
    <h3>上游出处</h3><ul>${sources.join("")}</ul>${excerpt}
    <p><a href="#routes">回到七条教材路线 ↑</a></p>
  </article>`;
}

export async function renderSourceBook() {
  const { sourceTrails } = await import("../content/infra/source-trails.ts");
  const { chaptersByKey, projects: engineeringProjects } =
    await import("../content/infra/books/library.ts");
  const { sourceRoutes } = await import("../content/infra/books/source-routes.ts");
  const routes = sourceRoutes.map((route) => {
    const entry = chaptersByKey.get(route.chapterKey);
    if (!entry) throw new Error("Unknown source chapter " + route.chapterKey);
    if (route.trail && !sourceTrails.some((t) => t.id === route.trail)) {
      throw new Error("Unknown excerpt " + route.trail);
    }
    return { route, chapter: entry.chapter, project: entry.book.project };
  });
  const projects = sourceTrails.map(
    (t) => `<li><a href="#${t.id}">${html(t.title)}</a></li>`,
  );
  const articles = await Promise.all(sourceTrails.map(trailMarkup));
  const downloads = await Promise.all(
    engineeringProjects.map(async (project) => {
      const archive = await readFile(
        new URL(`../public/infra-projects/${project.id}.zip`, import.meta.url),
      );
      const data = archive.toString("base64");
      return `<li id="project-${project.id}"><a download="${project.id}.zip" href="data:application/zip;base64,${data}">${html(project.title)} · ZIP</a><p>${html(project.setup)}</p></li>`;
    }),
  );
  const document = `<!doctype html>
    <html lang="zh-CN"><head>
      <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
      <title>工业源码阅读本 · MIKU AI Infra Lab</title>
      <style>
        html {color-scheme:light dark;font:17px/1.7 system-ui,sans-serif}
        body {max-width:58rem;margin:auto;padding:1.25rem;color:#172c2b;background:#fffefa;overflow-wrap:anywhere}
        a {color:#096060}
        a:focus-visible,summary:focus-visible {outline:3px solid #008378;outline-offset:3px}
        h1,h2,h3 {line-height:1.3} article {margin:4rem 0}
        section {border-top:1px solid #9aaead;padding:1rem 0}
        aside,.flow {background:#e9f3ef;padding:1rem}
        table {width:100%;border-collapse:collapse} th,td {border:1px solid #82948d;padding:.4rem;text-align:left;vertical-align:top} caption {text-align:left;font-weight:650}
        dt {background:#172a29;color:#fff;padding:.4rem .65rem}
        dt a {color:#9be1d9} dd {margin:.3rem .7rem 1rem}
        .file,code,pre {font-family:ui-monospace,monospace;font-size:.9em;white-space:pre-wrap}
        .flow {list-style:none;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:1rem}
        .flow small {display:block;color:#33615c}
        details {padding:.6rem 0} summary {cursor:pointer;font-weight:650}
        @media(max-width:42rem) {.flow {grid-template-columns:1fr} body {padding:1rem}}
        @media(prefers-color-scheme:dark) {
          body {background:#152320;color:#eef4ea} a,dt a {color:#94ded1}
          aside,.flow {background:#223630}.flow small {color:#9ccec1}dt {background:#0b1715}
        }
      </style></head><body><main>
      <h1>工业源码阅读本</h1><p>MIKU AI Infra Lab · 离线版</p>
      <p>七条教材路线均附正文、推演、修改练习和出处。PyTorch、NCCL、CUTLASS 与 Megatron-Core 另收录带许可的逐行源码摘读。正文、算例与配套工程可以离线取得。访问上游固定提交或安装所需软件时需要联网。</p>
      <h2 id="routes">七条教材路线</h2>
      <nav aria-label="七条教材路线"><ol>${routes.map(({ route, chapter }) => `<li><a href="#route-${route.id}">${html(route.name)} · ${html(chapter.title)}</a></li>`).join("")}</ol></nav>
      <h2>逐行源码摘读</h2>
      <nav id="projects" aria-label="项目目录"><ol>${projects.join("")}</ol></nav>
      <h2>配套工程源码</h2><p>下列下载随本页保存，解压后按说明运行。</p><ul>${downloads.join("")}</ul>
      ${routes.map(({ route, chapter, project }) => chapterMarkup(route, chapter, project)).join("")}
      ${articles.join("")}
    </main></body></html>`;
  return prettier.format(document, {
    ...(await prettier.resolveConfig(fileURLToPath(book))),
    parser: "html",
  });
}
export async function sourceBookArchive(operation, input) {
  const script = fileURLToPath(new URL("./infra-source-archive.py", import.meta.url));
  const command = promisify(execFile)("python3", [script, operation], {
    encoding: "buffer",
    maxBuffer: Infinity,
  });
  const [{ stdout }] = await Promise.all([
    command,
    pipeline(Readable.from([input]), command.child.stdin),
  ]);
  return stdout;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const html = await renderSourceBook();
  const zip = await sourceBookArchive("pack", html);
  await writeFile(book, html);
  await writeFile(new URL("reader.zip", book), zip);
}
