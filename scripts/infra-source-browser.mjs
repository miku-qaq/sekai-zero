import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { sourceBookArchive } from "./infra-source-book.mjs";

export async function checkSource(page, url) {
  const moe = page.locator("article#megatron-dispatch");
  const detail = moe.getByRole("region", { name: "当前调用步骤" });
  await page.goto(url("source/#megatron-dispatch-step-4"));
  await moe.waitFor({ state: "visible" });
  await detail.getByText("步骤 4 / 6").waitFor();
  const line = detail.getByRole("button", { name: /^L624/ });
  await line.focus();
  await line.press("Enter");
  await detail.getByText("L624 解读", { exact: true }).waitFor();
  assert.equal(await line.getAttribute("aria-pressed"), "true");
  assert.match(
    await detail.getByRole("link", { name: "上游 L624 ↗" }).getAttribute("href"),
    /\/c550cf6c41c31cd3ec72e05c25ea0c979f2b6631\/.*#L624$/,
  );
  await detail.getByRole("link", { name: "下一步 →" }).click();
  await detail.getByText("步骤 5 / 6").waitFor();
  await page.goBack();
  await detail.getByText("步骤 4 / 6").waitFor();
  await page.reload();
  await detail.getByText("步骤 4 / 6").waitFor();
  await moe.getByText("走完这条链，再检验一次", { exact: true }).click();
  await moe.getByText("核对推导", { exact: true }).click();
  await moe.getByText("rank 0 的 dispatch 发出 2 行", { exact: false }).waitFor();
  const projects = page.getByRole("navigation", { name: "选择源码项目" });
  const ring = projects.getByRole("link", { name: "NCCL", exact: true });
  await ring.focus();
  await ring.press("Enter");
  const nccl = page.locator("article#nccl-ring");
  await nccl.waitFor({ state: "visible" });
  assert.equal(await ring.getAttribute("aria-current"), "true");
  assert.equal(await moe.isVisible(), false);
  assert.equal(await nccl.getByRole("table").getByRole("row").count(), 5);
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1,
    ),
  );
  const singlePage = page.getByRole("link", { name: "在线阅读单页版" });
  const online = await page.context().newPage();
  try {
    const onlineUrl = new URL(await singlePage.getAttribute("href"), page.url());
    await online.goto(onlineUrl.href + "#cutlass-mainloop-step-6");
    await online.locator("#cutlass-mainloop-step-6").getByRole("heading").waitFor();
  } finally {
    await online.close();
  }

  const download = page.getByRole("link", { name: "下载离线阅读本 ZIP" });
  const [file] = await Promise.all([page.waitForEvent("download"), download.click()]);
  assert.equal(file.suggestedFilename(), "reader.zip");
  const binary = await readFile(await file.path());
  const canonical = new URL("../public/infra-source/reader.html", import.meta.url);
  assert.deepEqual(binary, await readFile(new URL("reader.zip", canonical)));
  const extracted = await sourceBookArchive("unpack", binary);
  assert.deepEqual(extracted, await readFile(canonical));

  const directory = await mkdtemp(join(tmpdir(), "infra-source-book-"));
  const context = await page
    .context()
    .browser()
    .newContext({
      viewport: page.viewportSize() ?? undefined,
      javaScriptEnabled: false,
    });
  try {
    const book = join(directory, "reader.html");
    await writeFile(book, extracted);
    // WebKit also blocks file: navigation when its transport is globally offline.
    // Deny HTTP(S) explicitly so the learner can still open the extracted local file.
    await context.route(/^https?:/, (route) => route.abort("internetdisconnected"));
    const offline = await context.newPage();
    const externalRequests = [];
    offline.on("request", (request) => {
      if (/^https?:/.test(request.url())) externalRequests.push(request.url());
    });
    await offline.goto(pathToFileURL(book).href + "#cutlass-mainloop-step-6");
    await offline.locator("#cutlass-mainloop-step-6").getByRole("heading").waitFor();
    assert.equal(await offline.locator("article.excerpt").count(), 4);
    assert.equal(await offline.locator("article.excerpt section").count(), 25);
    assert.equal(await offline.locator("article.route").count(), 7);
    const routes = offline.getByRole("navigation", { name: "七条教材路线" });
    for (const name of ["DeepSpeed", "Tutel", "MegaBlocks"]) {
      await routes.getByRole("link", { name: new RegExp("^" + name) }).click();
      const route = offline.locator("article.route:target");
      await route.getByText("核对修改结果", { exact: true }).click();
      await route.locator("details[open] p").waitFor();
    }
    const [source] = await Promise.all([
      offline.waitForEvent("download"),
      offline.locator('a[download="training.zip"]').click(),
    ]);
    assert.deepEqual(
      await readFile(await source.path()),
      await readFile(new URL("../public/infra-projects/training.zip", import.meta.url)),
    );
    const quiz = offline
      .locator("#cutlass-mainloop")
      .getByText("核对推导", { exact: true });
    await quiz.click();
    await offline
      .locator("#cutlass-mainloop")
      .getByText("正确值为 2×(10+26)+10=82。", { exact: false })
      .waitFor();
    assert.ok(
      await offline.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
    assert.deepEqual(externalRequests, []);
  } finally {
    await context.close();
    await rm(directory, { recursive: true, force: true });
  }
}
