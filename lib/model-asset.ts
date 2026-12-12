import { sitePath } from "./site-path";

// Use the first 12 hex digits of the GLB's SHA-256 under the stable download name.
const modelRevisions: Readonly<Record<string, string>> = {
  "astral-miku": "9c36b472f0e8",
  "collectibles/figure-001": "3851c1fd40f4",
  "collectibles/figure-002": "5bc5276cd657",
  "collectibles/figure-003": "359326793293",
  "collectibles/figure-004": "b363d5b91e38",
  "collectibles/figure-005": "dd298fee7cc7",
  "collectibles/figure-006": "85c057a2d469",
  "collectibles/figure-007": "81b3f87ed64a",
  "collectibles/figure-008": "f6d77d8d231c",
  "collectibles/figure-009": "ae206c6f168e",
  "collectibles/figure-010": "0f1bc3c394b1",
  "collectibles/figure-011": "ae2356c5010d",
  "collectibles/figure-012": "2ae162cac5d0",
  "collectibles/figure-013": "1859fdbd590a",
  "collectibles/figure-014": "183feb461eab",
  "collectibles/figure-015": "acf9bcb544b1",
  "collectibles/figure-016": "695385d7890b",
  "collectibles/figure-017": "25c002afb650",
  "collectibles/fufu-zodiac-2022-tiger": "e837cff9ebdc",
  "collectibles/fufu-zodiac-2023-rabbit": "6f36b6a768e3",
  "collectibles/fufu-zodiac-2024-dragon": "2bf93006e10d",
  "collectibles/fufu-zodiac-2025-snake": "494eee3a27f3",
  "collectibles/fufu-zodiac-2026-horse": "e11cd9178500",
  "controller-apex4-yae-miko": "31e8b33e2e40",
  "controller-switch-pro": "24a95515e235",
  "controller-switch2-pro": "3ab183ab6d35",
  "controller-xbox-carbon-black": "9a6d0e70efa7",
  "device-airpods-max-2": "a932e3b5e082",
  "device-airpods-pro-3": "78aed2bf90dd",
  "device-ipad-pro-m5": "d0e58907f06b",
  "device-iphone-17-pro": "9357040964b3",
  "device-nintendo-switch": "1f510bdc3377",
  "device-nintendo-switch-2": "296930231511",
  "headphone-sony-wh-1000xm5": "9153c657fac8",
  "headphone-sony-wh-1000xm6": "92502b0b11ed",
  "miku-arion": "7a1ffd018fb2",
  "miku-gs7": "19a03d700098",
  "miku-helios": "25c254b3a177",
  "miku-ryuo": "f017ba4ea154",
  "miku-thor": "fca41c41ec07",
  "miku-x870e": "3b866c2bedb0",
};

export function modelAsset(slug: string) {
  const version = modelRevisions[slug];
  return sitePath(`/models/${slug}.glb`) + (version ? `?v=${version}` : "");
}

export function modelPoster(slug: string, hd = false) {
  const rendition = hd ? "-poster-hd.webp" : "-poster.webp";
  const version = modelRevisions[slug] ?? (hd ? "" : "960");
  return sitePath(`/models/${slug}${rendition}`) + (version ? `?v=${version}` : "");
}

// The portrait is a separate Cycles exposure of this exact mesh. It is
// fetched on demand, never as part of the viewer's responsive placeholder.
export function figurePortrait(id: string) {
  const version = modelRevisions[`collectibles/${id}`];
  return sitePath(`/portraits/${id}.webp`) + (version ? `?v=${version}` : "");
}

export function triggerImage(slug: string) {
  const version = modelRevisions[slug];
  return (
    sitePath(`/models/${slug}-trigger-detail.webp`) + (version ? `?v=${version}` : "")
  );
}

export function coolingImage(slug: string, width: 960 | 1920 | 3840) {
  const suffix = { 960: "", 1920: "-1920", 3840: "-4k" }[width];
  const version = modelRevisions[slug] ?? (width === 960 ? "960" : "");
  return (
    sitePath(`/models/${slug}-cooling${suffix}.webp`) + (version ? `?v=${version}` : "")
  );
}

const blenderProjects: Readonly<Record<string, string>> = {
  "collectibles/figure-002": "miku-yoneyama",
  "collectibles/figure-003": "miku-fufu",
  "collectibles/figure-007": "kangel",
  "collectibles/figure-008": "elaina",
  "collectibles/figure-014": "frieren",
  "collectibles/figure-016": "miku-symphony",
  "collectibles/figure-017": "sakura-miku-hanami",
  "miku-ryuo": "rog-miku-ryuo",
};

export function blenderSource(slug: string) {
  const project = blenderProjects[slug];
  return project
    ? `https://raw.githubusercontent.com/miku-qaq/sekai-zero/main/artwork/blender/${project}.blend`
    : undefined;
}
