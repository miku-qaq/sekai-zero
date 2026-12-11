export const cartridgePath = "/collections/games/switch/";

// The generation and display code follow the shell shown in the collection.
// A Switch 2 Edition cover can appear on a black cartridge.
const editions = [
  {
    id: "xenoblade-x",
    title: "异度神剑 X 终极版",
    code: "LA-H-BAS6A-JPN-0",
    source: "https://store-jp.nintendo.com/item/software/D70010000116668",
    aliases: "异度之刃X 异度神剑X Xenoblade Chronicles X Definitive Edition",
  },
  {
    id: "fire-emblem-engage",
    title: "火焰之纹章 结合",
    code: "LA-H-AYFNA-JPN-0",
    source: "https://store-jp.nintendo.com/item/software/D70010000058801",
    aliases: "火纹 纹章结合 Fire Emblem Engage",
  },
  {
    id: "splatoon-3",
    title: "喷射战士 3",
    code: "LA-H-AV5JA-JPN-0",
    source: "https://www.nintendo.com/us/store/products/splatoon-3-switch/",
    aliases: "斯普拉遁3 喷喷3 Splatoon 3",
  },
  {
    id: "splatoon-raiders",
    title: "Splatoon Raiders",
    code: "LB-38002-JPN-0",
    source: "https://store-jp.nintendo.com/item/software/D70010000122823",
    aliases: "斯普拉遁 涂击队 喷射战士 突袭者",
  },
  {
    id: "fortunes-weave",
    title: "火焰之纹章 万缕千丝",
    code: "LB-7EF01-JPN-0",
    source: "https://store-jp.nintendo.com/item/software/D70010000126928",
    aliases: "火纹 万紫千红 Fire Emblem Fortune’s Weave",
  },
  {
    id: "balatro",
    title: "小丑牌",
    code: "LB-29202-JPN-0",
    source: "https://www.nintendo.com/us/store/products/balatro-switch-2/",
    aliases: "Balatro",
  },
  {
    id: "vampire-survivors",
    title: "吸血鬼幸存者",
    code: "LA-H-BAJ3A-JPN-0",
    source: "https://www.nintendo.com/us/store/products/vampire-survivors-switch/",
    aliases: "Vampire Survivors 吸血鬼生存者",
  },
  {
    id: "xenoblade-2",
    title: "异度神剑 2",
    code: "LA-H-ADENA-JPN-0",
    source: "https://store-jp.nintendo.com/item/software/D70010000122688",
    aliases: "异度之刃2 Xenoblade Chronicles 2",
  },
  {
    id: "metroid-prime-4",
    title: "密特罗德 究极 4 穿越未知",
    code: "LA-H-BGW5A-USA-0",
    source:
      "https://www.nintendo.com/us/store/products/metroid-prime-4-beyond-nintendo-switch-2-edition-switch-2/",
    aliases: "银河战士 Metroid Prime 4 Beyond",
  },
  {
    id: "mario-kart-world",
    title: "马里奥赛车世界",
    code: "LB-C3F00-JPN-0",
    source: "https://www.nintendo.com/us/store/products/mario-kart-world-switch-2/",
    aliases: "马力欧卡丁车世界 马车 Mario Kart World",
  },
  {
    id: "mario-odyssey",
    title: "超级马里奥 奥德赛",
    code: "LA-H-AAACA-JPN-0",
    source: "https://www.nintendo.com/us/store/products/super-mario-odyssey-switch/",
    aliases: "超级马力欧 奥德赛 Super Mario Odyssey",
  },
  {
    id: "brotato",
    title: "土豆兄弟",
    code: "LA-H-2EF01-JPN-0",
    source:
      "https://www.nintendo.com/us/store/products/brotato-nintendo-switch-2-edition-switch-2/",
    aliases: "Brotato",
  },
  {
    id: "xenoblade",
    title: "异度神剑 终极版",
    code: "LA-H-AUBQA-JPN-0",
    source: "https://store-jp.nintendo.com/item/software/D70010000122670",
    aliases: "异度之刃 Xenoblade Chronicles Definitive Edition",
  },
  {
    id: "pokemon-za",
    title: "宝可梦传说 Z-A",
    code: "LA-H-ALZLA-JPN-0",
    source:
      "https://www.nintendo.com/us/store/products/pokemon-legends-z-a-nintendo-switch-2-edition-switch-2/",
    aliases: "Pokemon Pokémon Legends Z-A 口袋妖怪",
  },
  {
    // The share button in the original capture covers the region and revision.
    id: "taiko",
    title: "太鼓达人 Nintendo Switch 版！",
    code: "LA-H-AGGXA",
    source: "https://store-jp.nintendo.com/item/software/D70010000001508",
    aliases: "Taiko no Tatsujin Drum 'n' Fun",
  },
];

export const cartridges = editions.map((entry) => ({
  ...entry,
  generation: entry.code.startsWith("LB-") ? (2 as const) : (1 as const),
  region: entry.code.includes("-JPN-")
    ? "日版"
    : entry.code.includes("-USA-")
      ? "美版"
      : "",
  image: `/cartridges/${entry.id}.webp`,
}));

export type Cartridge = (typeof cartridges)[number];

export const cartridgeCounts = {
  0: cartridges.length,
  1: cartridges.filter((card) => card.generation === 1).length,
  2: cartridges.filter((card) => card.generation === 2).length,
};

export function cartridgeLink(card: Cartridge) {
  return cartridgePath + "?card=" + card.id;
}
