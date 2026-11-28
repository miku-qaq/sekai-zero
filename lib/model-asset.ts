import { sitePath } from "./site-path";

// Use the first 12 hex digits of the GLB's SHA-256 under the stable download name.
const modelRevisions: Readonly<Record<string, string>> = {
  "astral-miku": "560cc8ffa296",
  "controller-apex4-yae-miko": "6c4cb4ef08e5",
  "controller-switch-pro": "97a5ab18eb66",
  "controller-switch2-pro": "d77539c0efec",
  "controller-xbox-carbon-black": "883e6607b102",
  "miku-arion": "4df13fc8096a",
  "miku-x870e": "e5c172482b7c",
};

export function modelAsset(slug: string) {
  const version = modelRevisions[slug];
  return sitePath(`/models/${slug}.glb`) + (version ? `?v=${version}` : "");
}
