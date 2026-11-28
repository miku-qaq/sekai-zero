import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
export async function checkBooks(page, url, width) {
  await page.goto(url("textbook/"));
  await page.getByRole("link", { name: "从第一个 C++ 程序开始" }).click();
  const position = page.getByRole("navigation", { name: "阅读位置" });
  await position.getByRole("link", { name: "教材书架" }).waitFor();
  if (width <= 850) {
    await page.getByText("展开全书目录", { exact: true }).click();
    await page.locator('details[open] nav a[aria-current="page"]').first().waitFor();
  } else await page.locator('aside nav a[aria-current="page"]').first().waitFor();
  await page.getByRole("link", { name: /下一章/ }).click();
  await page.waitForURL(/systems\/address-and-owner\/?$/);
  const fields = page.getByRole("group", { name: "我的课程进度" });
  await fields.getByRole("combobox").selectOption("learning");
  await fields.getByText("已保存到本机").waitFor();
  await page.goto(url(""));
  await page
    .locator('a[href$="/books/systems/address-and-owner/"]')
    .filter({ hasText: "继续学习" })
    .click();
  await page.locator("#practice summary").click();
  assert.ok((await page.locator("#practice details[open] p").innerText()).length > 5);
  const body = page.locator("#connections");
  await body.locator('a[href*="/course/"]').first().click();
  await page.locator('article header a[href*="/books/"]').first().waitFor();
  await page.goto(url("labs/memory-access/"), { waitUntil: "networkidle" });
  const predict = page.getByRole("spinbutton", { name: /先预测/ });
  const check = page.getByRole("button", { name: "核对预测" });
  await predict.fill("3");
  await check.click();
  await page.getByText(/再沿数据流核对一次.*4/).waitFor();
  await page.getByRole("combobox", { name: "相邻线程步长" }).selectOption("2");
  assert.equal(await predict.inputValue(), "");
  await predict.fill("8");
  await check.click();
  await page.getByText(/预测正确.*8/).waitFor();
  for (const id of ["operators", "training", "experts"]) {
    await page.goto(url("projects/" + id + "/"));
    const pending = page.waitForEvent("download");
    await page.getByRole("link", { name: "下载完整工程 ZIP" }).click();
    const result = await pending;
    assert.equal(result.suggestedFilename(), id + ".zip");
    const bytes = await readFile(await result.path());
    assert.equal(bytes.readUInt32LE(0), 0x04034b50, id);
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      id + " horizontal overflow",
    );
  }
}
