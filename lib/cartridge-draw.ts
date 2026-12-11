import type { Cartridge } from "@/content/cartridges";

export type DrawResult = { card: Cartridge; remaining: number };

/** One bag per distinct set of matches. A change of layout never resets a round. */
export function createCartridgeDraw() {
  const rounds = new Map<string, { pool: Cartridge[]; last?: Cartridge }>();

  return (cards: readonly Cartridge[]): DrawResult => {
    if (!cards.length) throw new RangeError("Empty cartridge selection");
    const key = cards
      .map((card) => card.id)
      .sort()
      .join(",");
    const round = rounds.get(key) ?? { pool: [] };
    if (!round.pool.length) {
      round.pool = [...cards];
      rounds.set(key, round);
    }
    // On a new round, leave the previous winner in the bag for a later draw.
    const choices =
      round.pool.length > 1
        ? round.pool.filter((card) => card.id !== round.last?.id)
        : round.pool;
    const card = choices[Math.floor(Math.random() * choices.length)];
    round.pool.splice(round.pool.indexOf(card), 1);
    round.last = card;
    return { card, remaining: round.pool.length };
  };
}
