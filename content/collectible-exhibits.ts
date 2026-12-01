import { figureCollection } from "./figures";
import { fufuCollection } from "./fufu";

export const collectibleRooms = [
  { id: "fufu", name: "Fufu 毛绒" },
  { id: "figures", name: "角色手办" },
] as const;

export type CollectibleExhibit = {
  id: string;
  room: (typeof collectibleRooms)[number]["id"];
  name: string;
  product: string;
  maker: string;
  source: string;
  reference: string | null;
};

export const collectibleExhibits: readonly CollectibleExhibit[] = [
  ...fufuCollection.map((entry) => ({
    id: entry.id,
    room: "fufu" as const,
    name:
      entry.kind === "large"
        ? "大 Fufu · 初音未来"
        : entry.year + " " + entry.motif + "年 Fufu",
    product: entry.title,
    maker: "SEGA",
    source: entry.officialUrl,
    reference: entry.image,
  })),
  ...figureCollection.flatMap(({ id, product, work }) =>
    product
      ? [
          {
            id,
            room: "figures" as const,
            name: product.title,
            product: work,
            maker: [product.manufacturer, product.scale].filter(Boolean).join(" · "),
            source: product.productUrl,
            reference: product.image,
          },
        ]
      : [],
  ),
];

export const collectibleAssetKey = (id: string) => "collectibles/" + id;
export const collectiblePath = (id: string) => `/collections/models/${id}/`;
