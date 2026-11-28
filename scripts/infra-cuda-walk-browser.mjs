import assert from "node:assert/strict";
export async function checkCudaWalk(page, url) {
  await page.goto(url("textbook/"));
  await page.getByRole("link", { name: "从第一个 kernel 到自己优化 GEMM" }).click();
  const map = page
    .getByRole("list")
    .filter({ has: page.getByRole("link", { name: "逐线程检查共享面板" }) });
  await map.waitFor({ state: "visible" });
  assert.equal(await map.locator(":scope > li").count(), 10);
  const download = page.waitForEvent("download");
  await map.getByRole("link", { name: /下载首个 kernel/ }).click();
  assert.equal((await download).suggestedFilename(), "first-add.cu");
  await map.getByRole("link", { name: "逐线程检查共享面板" }).click();
  const lab = page.getByRole("region", { name: "跟着一个线程走完 GEMM" });
  await lab.getByRole("button", { name: "累加这一块" }).click();
  const guess = lab.getByRole("spinbutton", { name: "预测累加值" });
  await guess.fill("6");
  await lab.getByRole("button", { name: "核对算式" }).click();
  await lab.getByRole("status").filter({ hasText: "再对照" }).waitFor();
  await guess.fill("5");
  await lab.getByRole("button", { name: "核对算式" }).click();
  await lab.getByRole("status").filter({ hasText: "算对了" }).waitFor();
  await lab.getByRole("button", { name: "转向下一块或写回" }).click();
  await lab.getByRole("button", { name: "带着 sum 进入下一块" }).click();
  await lab.getByRole("button", { name: "转向下一块或写回" }).click();
  await lab.getByText(/将 23 写进 C\[1,1\]/).waitFor();
  await lab.getByRole("combobox", { name: "矩阵形状" }).selectOption("1");
  await lab.getByRole("button", { name: "选择越界位置 [2,3]", exact: true }).click();
  const moved = lab.getByRole("cell").filter({ hasText: "我搬" });
  assert.equal(await moved.count(), 2);
  assert.match(await moved.first().innerText(), /A\[2,1\].*偏移 11/);
  assert.match(await moved.last().innerText(), /越界补 0/);
  await lab.getByRole("combobox", { name: "沿 K 维选择面板" }).selectOption("2");
  await lab.getByRole("button", { name: "转向下一块或写回" }).click();
  await lab.getByText(/跳过写回/).waitFor();
  assert.ok(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
    "CUDA lab spills outside reading viewport",
  );
  await page.getByRole("link", { name: /实作下一步/ }).click();
  await page.waitForURL(/performance\/timing-contract\/?$/);
}
