import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";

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
    await page.goto(url(""), { waitUntil: "networkidle" });
    const openSearch = page.getByRole("button", { name: "搜索", exact: true });
    if (width < 1000) await openSearch.tap();
    else await openSearch.click();
    const search = page.getByRole("searchbox");
    await search.fill("no-such-local-lesson");
    await page.getByText("没有匹配项", { exact: false }).waitFor();
    await search.fill("Pointers");
    await page
      .getByRole("dialog")
      .getByRole("link", { name: /课程.*指针/ })
      .click();
    await page.waitForURL(/course\/pointers\/?$/);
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
    assert.deepEqual(errors, []);
    await context.close();
    console.log(
      `PASS ${width}×${height} search, navigation, lab source, simulation controls, cross-tab preferences, persistent reading, backup round trip and dark mode`,
    );
  }
} finally {
  await browser.close();
}
