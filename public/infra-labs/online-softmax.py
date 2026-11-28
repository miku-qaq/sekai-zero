"""Tile one attention row and compare its output with dense stable softmax."""
import math
import random


def dense(scores, values, keep):
    active = [i for i, ok in enumerate(keep) if ok]
    width = len(values[0])
    if not active:
        return [0.0] * width
    maximum = max(scores[i] for i in active)
    weights = [math.exp(scores[i] - maximum) for i in active]
    denominator = math.fsum(weights)
    return [math.fsum(w * values[i][j] for i, w in zip(active, weights)) / denominator
            for j in range(width)]


def tiled(scores, values, keep, block):
    maximum, denominator = -math.inf, 0.0
    numerator = [0.0] * len(values[0])
    for start in range(0, len(scores), block):
        active = [i for i in range(start, min(start + block, len(scores))) if keep[i]]
        if not active:
            continue
        new_max = max(maximum, max(scores[i] for i in active))
        old_factor = math.exp(maximum - new_max)
        denominator *= old_factor
        numerator = [v * old_factor for v in numerator]
        for i in active:
            w = math.exp(scores[i] - new_max)
            denominator += w
            for j, v in enumerate(values[i]):
                numerator[j] += w * v
        maximum = new_max
    if not denominator:
        return [0.0] * len(numerator)
    return [v / denominator for v in numerator]


def close(left, right):
    return all(math.isclose(a, b, abs_tol=1e-11, rel_tol=1e-11)
               for a, b in zip(left, right))


def main():
    scores = [0.0, math.log(2), math.log(4)]
    assert close(tiled(scores, [[2], [4], [8]], [True] * 3, 2), [6.0])
    rng = random.Random(17)
    for scores in ([1000, 999, -1000, 1001], [-1100] * 4,
                   [rng.uniform(-4, 4) for _ in range(13)]):
        n = len(scores)
        values = [[rng.uniform(-3, 3) for _ in range(3)] for _ in scores]
        for keep in ([True] * n, [False] * n, [i >= 2 for i in range(n)],
                     [i == n - 1 for i in range(n)], [i % 2 == 0 for i in range(n)]):
            expected = dense(scores, values, keep)
            for block in (1, 2, 3, n + 1):
                assert close(tiled(scores, values, keep, block), expected)
                assert close(tiled([s + 1000 for s in scores], values, keep, block), expected)
    print("PASS row=6; dense agreement for shifted/extreme logits, empty tiles and all-masked rows")


if __name__ == "__main__":
    main()
