// Run with the site root (including any Pages prefix) as the first argument.
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium, webkit } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const base = new URL(process.argv[2] || "http://localhost:3000/");
if (!base.pathname.endsWith("/")) base.pathname += "/";

for (const engine of [chromium, webkit]) {
  const browser = await engine.launch({
    executablePath: engine === chromium ? process.env.CHROMIUM_EXECUTABLE : undefined,
  });
  try {
    const page = await browser.newPage({ isMobile: true, hasTouch: true });
    for (const path of ["", "collections/", "collections/games/"]) {
      const url = new URL(path, base).href;
      const response = await page.goto(url, { waitUntil: "domcontentloaded" });
      assert.equal(response.status(), 200, url);
      await page.evaluate(() => document.fonts.ready);
      for (const width of [320, 402, 768, 1194]) {
        await page.setViewportSize({ width, height: 810 });
        const label = `${engine.name()} ${width}px ${url}`;
        const result = await page.evaluate(() => {
          const root = document.documentElement;
          // The layout box can be correct even while the compositor clips it.
          const curve = getComputedStyle(root).getPropertyValue("--corner-surface");
          const group = document.querySelector('picture[data-sheet="group"]');
          const frames = group
            ? [group]
            : [
                ...document.querySelectorAll(
                  'a[href*="/games/switch"] [data-generation]',
                ),
              ];
          const insets = frames.map((item) => {
            const outer = (
              item.closest("a") || item.parentElement
            ).getBoundingClientRect();
            const inner = item.getBoundingClientRect();
            if (!inner.width || !inner.height) throw new Error("Missing cover");
            return Math.min(
              inner.left - outer.left,
              outer.right - inner.right,
              inner.top - outer.top,
              outer.bottom - inner.bottom,
            );
          });
          return {
            curve: curve.trim(),
            insets,
            overflow: root.scrollWidth - innerWidth,
          };
        });
        assert.equal(result.curve, "round", label);
        assert.equal(result.overflow, 0, label);
        assert.equal(result.insets.length, path ? 3 : 1, label);
        assert.ok(
          result.insets.every((px) => px >= 0),
          `${label} insets ${result.insets}`,
        );
      }
      console.log(engine.name(), url, "OK");
    }
  } finally {
    await browser.close();
  }
}
