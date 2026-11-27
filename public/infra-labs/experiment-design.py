"""Analyze a synthetic paired benchmark. Durations are illustrative."""
import math
import random
import statistics

# One pair per fresh job allocation; steady-state median time in milliseconds.
PAIRS = [(104, 100), (98, 96), (121, 119), (89, 90), (112, 110), (95, 93),
         (109, 107), (115, 113), (103, 101), (100, 101), (110, 107), (96, 94)]


def paired_speedup(pairs, repeats=10000):
    logs = [math.log(base / candidate) for base, candidate in pairs]
    rng = random.Random(2026)
    bootstrap = sorted(math.exp(statistics.mean(rng.choices(logs, k=len(logs))))
                       for _ in range(repeats))
    return (math.exp(statistics.mean(logs)), bootstrap[int(0.025 * repeats)],
            bootstrap[int(0.975 * repeats) - 1])


if __name__ == "__main__":
    assert paired_speedup([(3, 3), (8, 8)], 100) == (1, 1, 1)
    observed, low, high = paired_speedup(PAIRS)
    print(f"synthetic pairs={len(PAIRS)} speedup={observed:.4f} interval=[{low:.4f},{high:.4f}]")
