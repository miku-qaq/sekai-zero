import { checkCudaWalk } from "./infra-cuda-walk-browser.mjs";
import { checkBooks } from "./infra-books-browser.mjs";
import { checkBench } from "./infra-benchmark-browser.mjs";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { checkSource } from "./infra-source-browser.mjs";
import { checkTextbook } from "./infra-textbook-browser.mjs";
import { checkPractice } from "./infra-practice-browser.mjs";

const require = createRequire(import.meta.url);
const { chromium, webkit } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const engine = process.env.PLAYWRIGHT_ENGINE || "chromium";
assert.ok(["chromium", "webkit"].includes(engine), "expected chromium or webkit");
const base = new URL(process.argv[2] || "http://localhost:4177/infra/");
if (!base.pathname.endsWith("/")) base.pathname += "/";
const url = (path) => new URL(path, base).href;
const browser = await (engine === "webkit" ? webkit : chromium).launch({
  executablePath: engine === "chromium" ? process.env.CHROMIUM_EXECUTABLE : undefined,
});
try {
  for (const [width, height] of [
    [1440, 960],
    [820, 1180],
    [390, 844],
  ]) {
    const context = await browser.newContext({
      viewport: { width, height },
      hasTouch: width < 1000,
      isMobile: width < 1000,
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const indexUrl = /\/infra-search-[a-f0-9]+\.json$/;
    let indexRequests = 0;
    page.on("request", (request) => {
      if (indexUrl.test(request.url())) indexRequests++;
    });
    if (width === 1440) {
      await page.route(indexUrl, (route) => route.fulfill({ status: 503 }), {
        times: 1,
      });
    }
    await page.goto(url(""), { waitUntil: "networkidle" });
    assert.equal(indexRequests, 0);
    assert.equal(await page.locator("dialog a").count(), 0);
    const challenge = page.getByRole("region", { name: "先猜，再验算" });
    await challenge.getByRole("button", { name: "9 ms", exact: true }).click();
    await challenge.getByText("一起算一遍。").waitFor();
    await challenge.getByRole("button", { name: "11 ms", exact: true }).click();
    await challenge.getByText("算对了。").waitFor();
    assert.equal(
      await challenge.getByRole("link", { name: "看完整推导" }).getAttribute("href"),
      new URL("course/trace-critical-path/", base).pathname,
    );
    await challenge.getByRole("button", { name: "换一道题" }).click();
    await challenge.getByText("随堂挑战 · 推理流水").waitFor();
    const modelRoute = page.locator("#path-model details");
    await modelRoute.locator("summary").click();
    assert.equal(await modelRoute.locator("ol a").count(), 6);
    const openSearch = page.getByRole("button", { name: "搜索", exact: true });
    if (width < 1000) await openSearch.tap();
    else await openSearch.click();
    if (width === 1440) {
      await page.getByText("无法载入搜索索引。", { exact: true }).waitFor();
      await page.getByRole("button", { name: "重新载入", exact: true }).click();
    }
    const search = page.getByRole("searchbox");
    await search.fill("no-such-local-lesson");
    await page.getByText("没有匹配项", { exact: false }).waitFor();
    const expectedRequests = width === 1440 ? 2 : 1;
    assert.equal(indexRequests, expectedRequests);
    await page.getByRole("button", { name: "关闭", exact: true }).click();
    await page.getByRole("dialog").waitFor({ state: "hidden" });
    await page.keyboard.press("Control+k");
    await search.waitFor();
    assert.ok(await search.evaluate((input) => document.activeElement === input));
    assert.equal(await search.inputValue(), "");
    await search.fill("Pointers");
    await page
      .getByRole("dialog")
      .getByRole("link", { name: /课程.*指针/ })
      .click();
    await page.waitForURL(/course\/pointers\/?$/);
    assert.equal(indexRequests, expectedRequests);
    const fields = page.getByRole("group", { name: "我的课程进度" });
    await fields.getByRole("combobox").selectOption("read");
    await fields.getByLabel("已完成练习").check();
    await fields.getByLabel("需要复习").check();
    await page.reload({ waitUntil: "networkidle" });
    assert.equal(await fields.getByRole("combobox").inputValue(), "read");
    assert.ok(await fields.getByLabel("已完成练习").isChecked());
    assert.ok(await fields.getByLabel("需要复习").isChecked());
    assert.equal(await fields.getByLabel("已掌握").isChecked(), false);
    await page.getByRole("button", { name: "单步执行", exact: true }).click();
    await page.getByRole("button", { name: "上一步", exact: true }).click();
    await page.locator("summary").filter({ hasText: "阅读完整源码" }).click();
    const labSource = page.locator("details[open] pre").last();
    await labSource.waitFor();
    assert.match(await labSource.innerText(), /int main\(/);
    await page.goto(url("labs/cache-hierarchy/"), { waitUntil: "networkidle" });
    await page.getByLabel("每个 SM 的 L1 容量").selectOption("0");
    await page.getByRole("button", { name: "播放", exact: true }).click();
    await page.getByText(/^2 \/ \d+$/).waitFor();
    await page.getByRole("button", { name: "暂停", exact: true }).click();
    await page.getByRole("button", { name: "单步执行", exact: true }).click();
    await page.getByText(/^3 \/ \d+$/).waitFor();
    await page.getByRole("button", { name: "回到起点", exact: true }).click();
    assert.ok(await page.getByRole("button", { name: "上一步" }).isDisabled());
    await page.goto(url("research/"), { waitUntil: "networkidle" });
    await page.locator("#paper-lina select").selectOption("learning");
    await page.goto(url(""), { waitUntil: "networkidle" });
    const downloading = page.waitForEvent("download");
    await page.getByRole("button", { name: "导出进度" }).click();
    const exported = JSON.parse(
      await readFile(await (await downloading).path(), "utf8"),
    );
    assert.deepEqual(exported.courses.pointers, {
      reading: "read",
      exercise: true,
      lab: false,
      mastered: false,
      review: true,
    });
    assert.equal(exported.papers.lina, "learning");
    const upload = page.locator('input[type="file"]');
    await upload.setInputFiles({
      name: "bad.json",
      mimeType: "application/json",
      buffer: Buffer.from('{"version":9}'),
    });
    await page.getByText("导入失败。", { exact: false }).waitFor();
    exported.courses.pointers.reading = "new";
    exported.courses.pointers.lab = true;
    await upload.setInputFiles({
      name: "merge.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(exported)),
    });
    await page.getByText("已合并备份", { exact: false }).waitFor();
    await page.goto(url("course/pointers/"), { waitUntil: "networkidle" });
    assert.equal(await fields.getByRole("combobox").inputValue(), "read");
    assert.ok(await fields.getByLabel("已完成实验").isChecked());
    const peer = await context.newPage();
    await peer.goto(url("course/pointers/"), { waitUntil: "networkidle" });
    const other = peer.getByRole("group", { name: "我的课程进度" });
    await Promise.all([
      fields.getByLabel("需要复习").uncheck(),
      other.getByLabel("已掌握").check(),
    ]);
    await fields.getByRole("checkbox", { name: "已掌握", checked: true }).waitFor();
    await other.getByRole("checkbox", { name: "需要复习", checked: false }).waitFor();
    await peer.close();
    await page.reload({ waitUntil: "networkidle" });
    await fields.getByRole("checkbox", { name: "已掌握", checked: true }).waitFor();
    assert.equal(await fields.getByLabel("需要复习").isChecked(), false);
    await page.getByRole("button", { name: "切换到深色主题" }).click();
    assert.equal(await page.locator("html").getAttribute("data-theme"), "dark");
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      "horizontal overflow",
    );
    await page.goto(url("atlas/#reading-map"), { waitUntil: "networkidle" });
    const readingMap = page.locator("#reading-map");
    const servingIndex = readingMap
      .locator("details")
      .filter({ has: page.locator("summary", { hasText: "推理系统" }) });
    await servingIndex.locator("summary").click();
    assert.equal(await servingIndex.locator("li").count(), 40);
    const sampling = new URL("course/sampling-policy/", base);
    await page.goto(sampling.href, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "单步执行", exact: true }).click();
    await page.getByRole("button", { name: "上一步", exact: true }).click();
    await page.locator("#exercise summary").click();
    assert.match(await page.locator("#exercise details[open]").innerText(), /5\/17/);
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      "new course horizontal overflow",
    );
    if (width === 1440) {
      const collection = new URL("../collections/", base);
      const room = new URL("anime/", collection);
      await page.goto(collection.href, { waitUntil: "networkidle" });
      const originalURL = page.url();
      // The sentinel survives a client transition and disappears on full reload.
      await page.evaluate(() => {
        window.__collectionNavigationTest = true;
      });
      await page.locator(`a[href="${room.pathname}"]`).first().click();
      await page.waitForURL(
        (target) =>
          target.href === room.href ||
          (base.pathname === "/infra/" && target.href === room.href.slice(0, -1)),
      );
      await page.getByRole("heading", { name: "已看动画" }).waitFor();
      assert.equal(await page.evaluate(() => window.__collectionNavigationTest), true);
      await page.goBack();
      await page.waitForURL(originalURL);
      await page.locator(`a[href="${room.pathname}"]`).first().waitFor();
      assert.equal(await page.evaluate(() => window.__collectionNavigationTest), true);
    }
    await checkTextbook(page, url);
    await checkBooks(page, url, width);
    await checkCudaWalk(page, url);
    await checkSource(page, url);
    await checkPractice(page, url("practice/"));
    await checkBench(page, url("benchmarks/"));
    assert.deepEqual(errors, []);
    await context.close();
    console.log(
      `PASS ${width}×${height} search, navigation, lab source, simulation controls, cross-tab preferences, persistent reading, backup round trip and dark mode`,
    );
  }
} finally {
  await browser.close();
}
