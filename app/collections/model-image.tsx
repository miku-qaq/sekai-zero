import type { ImgHTMLAttributes } from "react";
import { sitePath } from "@/lib/site-path";

type Props = Pick<
  ImgHTMLAttributes<HTMLImageElement>,
  "className" | "fetchPriority" | "loading"
> & {
  slug: string;
  alt: string;
  sizes: string;
  kind?: "poster" | "cooling";
};

export function ModelImage({ slug, kind = "poster", alt, sizes, ...props }: Props) {
  const base = sitePath(`/models/${slug}-${kind}`);
  const preview = base + ".webp?v=960";
  const candidates =
    kind === "poster"
      ? `${preview} 960w, ${base}-hd.webp 2400w`
      : `${preview} 960w, ${base}-1920.webp 1920w, ${base}-4k.webp 3840w`;
  return (
    <picture>
      <source type="image/webp" srcSet={candidates} sizes={sizes} />
      <img src={base + ".webp"} width={960} height={540} alt={alt} {...props} />
    </picture>
  );
}
