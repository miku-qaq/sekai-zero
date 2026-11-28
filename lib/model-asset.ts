import { sitePath } from "./site-path";

// Fingerprinted URLs let returning visitors fetch updated prints under stable filenames.
const printRevisions: Readonly<Record<string, string>> = {
  "astral-miku": "560cc8ffa296",
  "miku-arion": "4df13fc8096a",
  "miku-x870e": "e5c172482b7c",
  "miku-xg27": "ee36ae1d2ea6",
};

export function modelAsset(slug: string) {
  const version = printRevisions[slug];
  return sitePath(`/models/${slug}.glb`) + (version ? `?v=${version}` : "");
}
