import { sitePath } from "./site-path";

// Use the first 12 hex digits of the GLB's SHA-256 under the stable download name.
const modelRevisions: Readonly<Record<string, string>> = {
  "astral-miku": "9c36b472f0e8",
  "collectibles/figure-001": "b985372c7246",
  "collectibles/figure-002": "0314c309c27a",
  "collectibles/figure-003": "359326793293",
  "collectibles/figure-004": "24a579184884",
  "collectibles/figure-005": "cc2cca03f183",
  "collectibles/figure-006": "93f4b4892d32",
  "collectibles/figure-007": "486d696e9975",
  "collectibles/figure-008": "c1e867fe9a47",
  "collectibles/figure-009": "3ea5c1b9fab2",
  "collectibles/figure-010": "46b6485dc35a",
  "collectibles/figure-011": "b32298193b60",
  "collectibles/figure-012": "f35b79e1c065",
  "collectibles/figure-013": "82d03f361f2c",
  "collectibles/figure-014": "b947612a6abd",
  "collectibles/figure-015": "e8b82babc0a2",
  "collectibles/figure-016": "4204b62330a0",
  "collectibles/figure-017": "699e2717cb16",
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
  "collectibles/figure-003": "miku-fufu",
  "collectibles/figure-007": "kangel",
  "collectibles/figure-014": "frieren",
  "collectibles/figure-016": "miku-symphony",
  "miku-ryuo": "rog-miku-ryuo",
};

export function blenderSource(slug: string) {
  const project = blenderProjects[slug];
  return project
    ? `https://raw.githubusercontent.com/miku-qaq/sekai-zero/main/artwork/blender/${project}.blend`
    : undefined;
}
