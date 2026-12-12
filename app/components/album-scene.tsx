import Image from "next/image";
import type { ChannelId } from "@/lib/character-channel";
import { sitePath } from "@/lib/site-path";

export const sceneDescriptions: Record<ChannelId, string> = {
  miku: "春日河畔，初音未来侧脸望着一片飘来的樱花瓣。",
  elaina: "伊蕾娜坐在沿湖行驶的电车里，低头查看手里的地图。",
  bocchi: "演出后台，波奇靠着黑色吉他，在笔记本上写谱。",
};

export function AlbumScene({
  character,
  sizes,
  describe = false,
}: {
  character: ChannelId;
  sizes: string;
  describe?: boolean;
}) {
  return (
    <Image
      src={sitePath(
        `/artwork/interludes/${character === "miku" ? "miku-spring" : character}.webp`,
      )}
      alt={describe ? sceneDescriptions[character] : ""}
      width={1254}
      height={414}
      sizes={sizes}
      draggable={false}
    />
  );
}
