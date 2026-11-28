"""Fit a synthetic alpha/bandwidth model. Size in KiB, time in microseconds."""


def fit(first, second):
    size1, t1 = first
    size2, t2 = second
    slope = (t2 - t1) / (size2 - size1)
    return t1 - slope * size1, 1 / slope


def ring(payload, ranks, alpha, bandwidth):
    return 2 * (ranks - 1) * (alpha + payload / (ranks * bandwidth))


if __name__ == "__main__":
    alpha, bandwidth = fit((8, 6), (72, 22))
    holdout = alpha + 40 / bandwidth
    assert (alpha, bandwidth, holdout) == (4, 4, 14)
    for payload, expected in [(16, 30), (64, 48)]:
        assert ring(payload, 4, alpha, bandwidth) == expected
    assert ring(16, 1, alpha, bandwidth) == 0
    residual = 21 - holdout  # Deliberately alter the holdout observation.
    print(f"PASS alpha={alpha:g} bandwidth={bandwidth:g} holdout={holdout:g} residual={residual:g}")
