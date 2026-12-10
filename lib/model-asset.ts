import { sitePath } from "./site-path";

// Use the first 12 hex digits of the GLB's SHA-256 under the stable download name.
const modelRevisions: Readonly<Record<string, string>> = {
  "astral-miku": "c8354ddbc3b2",
  "collectibles/figure-001": "f39357cc7e9d",
  "collectibles/figure-002": "f7c169cb21df",
  "collectibles/figure-003": "a0119829cde8",
  "collectibles/figure-004": "83846de1bcf1",
  "collectibles/figure-005": "7cc44a26b6fc",
  "collectibles/figure-006": "6cc62d839dbe",
  "collectibles/figure-007": "dfce1af2fde9",
  "collectibles/figure-008": "faf54684434f",
  "collectibles/figure-009": "118ecf6d6168",
  "collectibles/figure-010": "a24234fffcd3",
  "collectibles/figure-011": "7e251f2e8f5d",
  "collectibles/figure-012": "f20eff195776",
  "collectibles/figure-013": "31b000467640",
  "collectibles/figure-014": "f66c3bd412de",
  "collectibles/figure-015": "060a5f39c726",
  "collectibles/figure-016": "db7d3de50e73",
  "collectibles/figure-017": "f3922fc51b2b",
  "collectibles/fufu-zodiac-2022-tiger": "6e9e8ca0ae5d",
  "collectibles/fufu-zodiac-2023-rabbit": "dd27079673e5",
  "collectibles/fufu-zodiac-2024-dragon": "a13174a961da",
  "collectibles/fufu-zodiac-2025-snake": "00c830671698",
  "collectibles/fufu-zodiac-2026-horse": "437ef516523a",
  "controller-apex4-yae-miko": "6c4cb4ef08e5",
  "controller-switch-pro": "2f88d8620591",
  "controller-switch2-pro": "3bc187d2035d",
  "controller-xbox-carbon-black": "29094b27179c",
  "device-airpods-max-2": "c979c0c2ada6",
  "miku-arion": "4df13fc8096a",
  "miku-ryuo": "d3d45cf9e4f6",
  "miku-x870e": "e5c172482b7c",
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
