import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";

export async function checkPractice(page, url) {
  await page.goto(url, { waitUntil: "networkidle" });
  assert.equal(await page.locator("#coding article").count(), 6);
  const downloads = page.locator("#coding a[download]");
  assert.equal(await downloads.count(), 3);
  await page
    .locator("#coding summary")
    .filter({ hasText: "完成后对照参考实现" })
    .click();
  for (const a of await downloads.all()) {
    const [download] = await Promise.all([page.waitForEvent("download"), a.click()]);
    const name = download.suggestedFilename();
    assert.ok(["training_tasks.py", "grade.py", "solutions.py"].includes(name));
    assert.deepEqual(
      await readFile(await download.path()),
      await readFile(new URL("../public/infra-practice/" + name, import.meta.url)),
    );
  }
  assert.ok(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  const exam = page.locator("#exam");
  const questions = exam.locator("fieldset");
  const numbers = exam.getByRole("textbox");
  const submit = exam.getByRole("button", { name: "交卷评分" });
  const score = exam.getByRole("status");
  assert.ok(await submit.isDisabled());
  await numbers.first().fill("16");
  await page.reload({ waitUntil: "networkidle" });
  assert.equal(await numbers.first().inputValue(), "16");
  await exam.getByRole("combobox").selectOption("进阶");
  assert.match(await score.textContent(), /0 \/ 4/);
  await page.reload({ waitUntil: "networkidle" });
  assert.equal(await exam.getByRole("combobox").inputValue(), "进阶");
  await exam.getByRole("combobox").selectOption("基础");
  assert.equal(await numbers.first().inputValue(), "16");
  await numbers.nth(1).fill("36");
  await exam.getByRole("radio").nth(1).focus();
  await page.keyboard.press("Space");
  await numbers.nth(2).fill("4");
  await submit.click();
  await exam.getByText("得分 3 / 4（75%）").waitFor();
  assert.equal(await exam.getByRole("link", { name: "回到对应课程" }).count(), 4);
  await page.reload({ waitUntil: "networkidle" });
  await exam.getByText("得分 3 / 4（75%）").waitFor();
  await exam.getByRole("button", { name: "重做错题" }).click();
  assert.equal(await questions.count(), 1);
  await numbers.first().fill("32");
  await submit.click();
  await exam.getByText("得分 1 / 1（100%）").waitFor();
  await exam.getByRole("button", { name: "换一套完整试卷" }).click();
  assert.equal(await questions.count(), 4);
  await exam.getByText("B 卷 · 标准测验 · 4 题").waitFor();
  assert.match(await score.textContent(), /0 \/ 4/);
}
