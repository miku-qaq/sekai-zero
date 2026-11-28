import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

export async function checkTextbook(page, url) {
  await page.goto(url("course/moe-routing/"));
  const tag = page.locator('article header a[href*="?q="]').first();
  const topic = await tag.textContent();
  await tag.click();
  const search = page.getByRole("searchbox", { name: "知识点或技术标题" });
  await page.waitForFunction(
    (t) => document.querySelector("#knowledge-index input[type=search]")?.value === t,
    topic,
  );
  await search.fill("no_such_training_concept");
  await page.getByText("没有匹配的课文", { exact: false }).waitFor();
  await search.fill("moe");
  await page.getByRole("combobox", { name: "教材分册" }).selectOption("experts");
  await page.locator("#knowledge-index details[open] li a").first().waitFor();
  await page.getByRole("link", { name: "进入分步案例", exact: false }).click();
  await page.locator('label[for="moe-stage-5"]').click();
  await page.getByRole("heading", { name: "第 5 步 · 反向交换" }).waitFor();
  assert.match(
    await page.getByRole("region", { name: "第 5 步 · 反向交换" }).innerText(),
    /dW₂=5.125/,
  );
  const selected = page.getByRole("radio", { name: "5 · 反向交换" });
  assert.ok(await selected.isChecked());
  await selected.focus();
  await page.keyboard.press("ArrowRight");
  await page.getByRole("heading", { name: "第 6 步 · 一次更新" }).waitFor();
  assert.equal(await page.getByRole("table").getByRole("row").count(), 4);
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "下载完整实验 moe-step.py" }).click();
  assert.match(
    await readFile(await (await download).path(), "utf8"),
    /dist.all_to_all_single/,
  );
  assert.ok(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    "textbook overflow",
  );
}
