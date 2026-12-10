import { sitePath } from "./site-path";

// Use the first 12 hex digits of the GLB's SHA-256 under the stable download name.
const modelRevisions: Readonly<Record<string, string>> = {
  "astral-miku": "9c36b472f0e8",
  "collectibles/figure-001": "256c60153f95",
  "collectibles/figure-002": "ba2cef2b0703",
  "collectibles/figure-003": "359326793293",
  "collectibles/figure-004": "73a39b9dd1e5",
  "collectibles/figure-005": "96bf8e9d7aee",
  "collectibles/figure-006": "43af3725f0dc",
  "collectibles/figure-007": "ad64cab89945",
  "collectibles/figure-008": "0f2df444a979",
  "collectibles/figure-009": "37c363187e21",
  "collectibles/figure-010": "749d0ebe0e48",
  "collectibles/figure-011": "e8a4fe0ca91a",
  "collectibles/figure-012": "875dfdafa51f",
  "collectibles/figure-013": "05ed702f6bc5",
  "collectibles/figure-014": "c8046d67d684",
  "collectibles/figure-015": "6c10fa5acaed",
  "collectibles/figure-016": "684814322f7d",
  "collectibles/figure-017": "f39c98dc5988",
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
  "collectibles/figure-016": "miku-symphony",
  "miku-ryuo": "rog-miku-ryuo",
};

export function blenderSource(slug: string) {
  const project = blenderProjects[slug];
  return project
    ? `https://raw.githubusercontent.com/miku-qaq/sekai-zero/main/artwork/blender/${project}.blend`
    : undefined;
}
