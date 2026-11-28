// A 2×2 thread block makes every cooperative load and both edge masks visible.
export const tileSide = 2;
export const threadCases = [
  {
    name: "第一题 · 2×3 乘 3×2",
    a: [
      [1, 2, 3],
      [4, 5, 6],
    ],
    b: [
      [1, 0],
      [0, 1],
      [2, 3],
    ],
  },
  {
    name: "迁移题 · 3×5 乘 5×3",
    a: [
      [1, 0, -1, 2, 3],
      [2, 1, 3, -1, 0],
      [-1, 2, 0, 1, 4],
    ],
    b: [
      [1, 2, -1],
      [0, 1, 3],
      [2, -1, 0],
      [1, 0, 2],
      [-2, 3, 1],
    ],
  },
];
type Matrix = number[][];
function read(matrix: Matrix, row: number, col: number) {
  const valid = row < matrix.length && col < matrix[0].length;
  return {
    row,
    col,
    offset: valid ? row * matrix[0].length + col : null,
    value: valid ? matrix[row][col] : 0,
  };
}
export function inspectThread(
  example: (typeof threadCases)[number],
  row: number,
  col: number,
  panel: number,
) {
  const { a, b } = example;
  const m = a.length,
    k = a[0].length,
    n = b[0].length;
  const ty = row % tileSide,
    tx = col % tileSide;
  const by = Math.floor(row / tileSide),
    bx = Math.floor(col / tileSide);
  const base = panel * tileSide;
  const left = Array.from({ length: tileSide }, (_, y) =>
    Array.from({ length: tileSide }, (_, x) => read(a, by * tileSide + y, base + x)),
  );
  const right = Array.from({ length: tileSide }, (_, y) =>
    Array.from({ length: tileSide }, (_, x) => read(b, base + y, bx * tileSide + x)),
  );
  let before = 0;
  for (let q = 0; q < base; q++)
    before += read(a, row, q).value * read(b, q, col).value;
  const terms = left[ty].map((item, j) => [item.value, right[j][tx].value] as const);
  const after = terms.reduce((sum, [x, y]) => sum + x * y, before);
  return {
    m,
    n,
    k,
    ty,
    tx,
    by,
    bx,
    base,
    left,
    right,
    before,
    terms,
    after,
    valid: row < m && col < n,
    last: base + tileSide >= k,
  };
}
