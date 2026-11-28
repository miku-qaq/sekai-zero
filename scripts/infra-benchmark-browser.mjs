import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

export async function checkBench(page, url) {
  await page.goto(url, { waitUntil: "networkidle" });
  await page
    .getByRole("heading", { name: "硬件实测与论文复现", exact: true })
    .waitFor();
  const att = page.locator("#attention");
  await att.getByLabel("注意力执行后端").selectOption("cpu");
  await att.getByLabel("序列长度 S").selectOption("128");
  await att.getByRole("rowheader", { name: "PyTorch 稠密", exact: true }).waitFor();
  await att.getByLabel("注意力执行后端").selectOption("mps");
  await att.getByLabel("序列长度 S").selectOption("512");
  await att.locator("summary").filter({ hasText: "查看逐轮样本" }).click();
  assert.match(
    await att.locator("details[open] dd").first().innerText(),
    /^\d+\.\d{5}( · \d+\.\d{5}){8} ms$/,
  );
  await att.getByLabel("注意力执行后端").selectOption("cuda");
  await att.getByLabel("序列长度 S").selectOption("1024");
  await att.getByRole("rowheader", { name: "cuBLAS 稠密", exact: true }).waitFor();
  const trace = page.locator("#cuda-trace");
  await trace.getByText("查看开始时刻、grid 和寄存器", { exact: true }).click();
  assert.equal(await trace.locator("details[open] li").count(), 4);
  const buckets = page.locator("#buckets");
  await buckets.getByLabel("每个 rank 的总梯度").selectOption("65536");
  await buckets.getByText(/16,384 个 FP32/).waitFor();
  await buckets.getByText("看 NCCL 双卡原始活动记录", { exact: true }).click();
  assert.equal(await buckets.locator("details[open] li").count(), 8);
  const ddp = page.locator("#ddp-backward");
  await ddp.getByLabel("选择 DDP rank").selectOption("1");
  await ddp.getByLabel("选择旁路追踪的桶上限").selectOption("0");
  assert.equal(await ddp.locator("ol li").count(), 8);
  await ddp.getByLabel("选择旁路追踪的桶上限").selectOption("1");
  await ddp
    .locator("ol")
    .getByText(/2,?048 KiB/)
    .waitFor();
  assert.equal(await ddp.locator("ol li").count(), 1);
  const pack = page.getByRole("link", { name: /下载完整实验包/ });
  const asset = await pack.getAttribute("href");
  const bundle = await page.request.get(new URL(asset, page.url()).href);
  assert.ok(bundle.ok());
  assert.deepEqual(
    await bundle.body(),
    await readFile(
      new URL("../public/infra-bench/benchmark-pack.zip", import.meta.url),
    ),
  );
  assert.ok(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    "benchmark horizontal overflow",
  );
}
