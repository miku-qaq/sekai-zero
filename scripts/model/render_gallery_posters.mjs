/**
 * Run the local exhibit site, then render all posters or the listed model IDs.
 *   node scripts/model/render_gallery_posters.mjs http://localhost:3000/ [id ...]
 *   node scripts/model/render_gallery_posters.mjs http://localhost:3000/ --collectibles [collectible-id ...]
 *   node scripts/model/render_gallery_posters.mjs http://localhost:3000/ --triggers [controller-id ...]
 * Uses sharp and Playwright Chromium. PLAYWRIGHT_MODULE and CHROMIUM_EXECUTABLE
 * can point to an existing Playwright install and browser. Set POSTER_OUTPUT_DIR
 * to stage the resulting pictures outside the site's public directory.
 */
import assert from "node:assert/strict";
import { mkdir, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import sharp from "sharp";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const base = new URL(process.argv[2] || "http://localhost:3000/");
if (!base.pathname.endsWith("/")) base.pathname += "/";
const collectibles = process.argv.includes("--collectibles");
const assetDir = collectibles ? "models/collectibles" : "models";
const modelDir = path.resolve(import.meta.dirname, "../../public", assetDir);
const outputDir = process.env.POSTER_OUTPUT_DIR || modelDir;
const modelFiles = (await readdir(modelDir)).filter((name) => name.endsWith(".glb"));
const triggerDetail = process.argv.includes("--triggers");
const slugs = process.argv
  .slice(3)
  .filter((arg) => arg !== "--triggers" && arg !== "--collectibles");
if (!slugs.length)
  slugs.push(
    ...modelFiles
      .filter((name) => !triggerDetail || name.startsWith("controller-"))
      .map((name) => name.slice(0, -4))
      .sort(),
  );

const stageWidth = 1600;
const stageHeight = 900;
const pixelRatio = 2;
const captureStyle = `
  [data-astral-stage] {
    position: fixed !important; z-index: 2147483647 !important;
    top: 0 !important; left: 0 !important;
    width: ${stageWidth}px !important; height: ${stageHeight}px !important;
    max-width: none !important; max-height: none !important;
    border-radius: 0 !important; aspect-ratio: auto !important;
  }
  [data-astral-stage]::before, [data-astral-stage]::after { display: none !important; }
  header.site-header { visibility: hidden !important; }
`;

async function render(context, slug) {
  assert.ok(modelFiles.includes(slug + ".glb"), "Unknown exhibit " + slug);
  const section = slug === "astral-miku" ? "devices" : "models";
  const page = await context.newPage();
  try {
    const modelPath = new URL(`${assetDir}/${slug}.glb`, base).pathname;
    let modelResponse;
    page.on("response", (response) => {
      if (new URL(response.url()).pathname === modelPath && response.ok()) {
        modelResponse = response;
      }
    });
    await page.goto(new URL(`collections/${section}/${slug}/`, base).href, {
      waitUntil: "domcontentloaded",
    });
    const stage = page.locator("[data-astral-stage]");
    await stage.scrollIntoViewIfNeeded();
    await page.locator('[data-astral-state="ready"]').waitFor({ timeout: 60000 });
    assert.ok(modelResponse, `Exhibit did not load ${modelPath}`);
    const diskModel = await readFile(path.join(modelDir, slug + ".glb"));
    assert.ok(
      (await modelResponse.body()).equals(diskModel),
      "Render source differs from the local GLB",
    );
    if (triggerDetail) {
      // The capture sheet puts the WebGL stage above the controls.
      await page.getByRole("button", { name: "查看扳机" }).dispatchEvent("click");
      await page
        .getByRole("group", { name: "扳机控制" })
        .getByRole("combobox")
        .selectOption("right", { force: true });
    }
    const backing = await page.waitForFunction(
      ([w, h]) => {
        const canvas = document.querySelector("[data-astral-stage] canvas");
        if (
          canvas?.width >= w &&
          canvas?.height >= h &&
          getComputedStyle(canvas).opacity === "1"
        ) {
          return [canvas.width, canvas.height];
        }
      },
      [stageWidth * pixelRatio, stageHeight * pixelRatio],
    );
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        ),
    );
    const pixels = await stage.screenshot({ animations: "disabled", scale: "device" });
    if (triggerDetail) {
      assert.equal(
        await page.locator("[data-astral-view]").getAttribute("data-astral-view"),
        "triggers",
        "The viewer changed while capturing the trigger detail",
      );
      assert.equal(
        await page
          .getByRole("group", { name: "扳机控制" })
          .getByRole("combobox")
          .inputValue(),
        "right",
      );
    }
    const meta = await sharp(pixels).metadata();
    assert.equal(meta.width, stageWidth * pixelRatio);
    assert.equal(meta.height, stageHeight * pixelRatio);

    const outputs = triggerDetail
      ? [{ suffix: "-trigger-detail.webp", width: 2400, quality: 91 }]
      : [
          { suffix: "-poster.webp", width: 960, quality: 86 },
          { suffix: "-poster-hd.webp", width: 2400, quality: 91 },
        ];
    const encoded = [];
    for (const { suffix, width, quality } of outputs) {
      const bytes = await sharp(pixels)
        .resize({ width, kernel: "lanczos3" })
        .webp({ quality, effort: 6, smartSubsample: true })
        .toBuffer();
      encoded.push([slug + suffix, bytes]);
    }
    console.log(
      `${slug}  GL ${(await backing.jsonValue()).join("×")} → ${meta.width}×${meta.height} → ${outputs.map(({ width }) => width + "×" + (width * stageHeight) / stageWidth).join(", ")}`,
    );
    return encoded;
  } finally {
    await page.close();
  }
}

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
  args: ["--enable-webgl", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
const pictures = [];
try {
  const context = await browser.newContext({
    viewport: { width: stageWidth, height: stageHeight },
    deviceScaleFactor: pixelRatio,
    reducedMotion: "reduce",
    colorScheme: "light",
  });
  await context.addInitScript((css) => {
    window.addEventListener(
      "DOMContentLoaded",
      () => {
        const sheet = document.createElement("style");
        sheet.textContent = css;
        document.head.appendChild(sheet);
      },
      { once: true },
    );
  }, captureStyle);
  for (const slug of slugs) pictures.push(...(await render(context, slug)));
} finally {
  await browser.close();
}

// Installing assets only after capture avoids the dev server reloading an open
// exhibit as a consequence of its own poster changing.
await mkdir(outputDir, { recursive: true });
for (const [name, bytes] of pictures) {
  const destination = path.join(outputDir, name);
  const temp = destination + "." + process.pid + ".tmp";
  try {
    await writeFile(temp, bytes);
    await rename(temp, destination);
  } finally {
    await rm(temp, { force: true });
  }
}
