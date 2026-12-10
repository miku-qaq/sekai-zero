import { sitePath } from "./site-path";

// Use the first 12 hex digits of the GLB's SHA-256 under the stable download name.
const modelRevisions: Readonly<Record<string, string>> = {
  "astral-miku": "9c36b472f0e8",
  "collectibles/figure-001": "76870d7611c0",
  "collectibles/figure-002": "ac4b375d83da",
  "collectibles/figure-003": "359326793293",
  "collectibles/figure-004": "2a63ed190cc3",
  "collectibles/figure-005": "7a25d70d7b9f",
  "collectibles/figure-006": "2806f84eccd5",
  "collectibles/figure-007": "adc8858552d2",
  "collectibles/figure-008": "db0e7bcff550",
  "collectibles/figure-009": "e69e3887a037",
  "collectibles/figure-010": "ac022865eca0",
  "collectibles/figure-011": "7f4b42aa815b",
  "collectibles/figure-012": "a6310071d41c",
  "collectibles/figure-013": "7bb70a1cce7a",
  "collectibles/figure-014": "c9f58d2d2008",
  "collectibles/figure-015": "686589141190",
  "collectibles/figure-016": "9ff34ab250cc",
  "collectibles/figure-017": "578c4b8d352d",
  "collectibles/fufu-zodiac-2022-tiger": "e837cff9ebdc",
  "collectibles/fufu-zodiac-2023-rabbit": "204bf545a7eb",
  "collectibles/fufu-zodiac-2024-dragon": "a121dbb277e0",
  "collectibles/fufu-zodiac-2025-snake": "494eee3a27f3",
  "collectibles/fufu-zodiac-2026-horse": "e11cd9178500",
  "controller-apex4-yae-miko": "8da153b2a2ce",
  "controller-switch-pro": "24a95515e235",
  "controller-switch2-pro": "8c382b780331",
  "controller-xbox-carbon-black": "9a6d0e70efa7",
  "device-airpods-max-2": "a932e3b5e082",
  "device-airpods-pro-3": "78aed2bf90dd",
  "device-ipad-pro-m5": "d0e58907f06b",
  "device-iphone-17-pro": "9357040964b3",
  "device-nintendo-switch": "1f510bdc3377",
  "device-nintendo-switch-2": "296930231511",
  "headphone-sony-wh-1000xm5": "ad42cc157dd1",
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
  "collectibles/figure-003": "miku-fufu",
  "collectibles/figure-007": "kangel",
  "collectibles/figure-016": "miku-symphony",
  "miku-ryuo": "rog-miku-ryuo",
};

export function blenderSource(slug: string) {
  const project = blenderProjects[slug];
  return project
    ? `https://raw.githubusercontent.com/miku-qaq/sekai-zero/main/artwork/blender/${project}.blend`
    : undefined;
}
