import assert from "node:assert/strict";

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
  const download = page.getByRole("link", { name: "下载离线阅读本 HTML" });
  const offlineUrl = new URL(await download.getAttribute("href"), page.url());
  assert.equal(await download.getAttribute("download"), "");
  const offline = await page.context().newPage();
  try {
    await offline.goto(offlineUrl.href + "#cutlass-mainloop-step-6");
    await offline.locator("#cutlass-mainloop-step-6").getByRole("heading").waitFor();
    assert.equal(await offline.locator("article").count(), 4);
    assert.equal(await offline.locator("article section").count(), 25);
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
  } finally {
    await offline.close();
  }
}
