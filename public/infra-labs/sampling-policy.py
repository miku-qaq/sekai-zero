"""Compute nucleus support exactly for a small distribution; stable tie order."""
import math


def distribution(probs, temperature, top_p):
    if not math.isfinite(temperature) or temperature <= 0 or not 0 < top_p <= 1:
        raise ValueError("finite temperature > 0 and 0 < top_p <= 1 required")
    if not probs or any(not math.isfinite(p) or p < 0 for p in probs) or max(probs) == 0:
        raise ValueError("finite nonnegative probabilities with positive total required")
    # Zero-probability tokens have no support. Shift before division for tiny temperatures.
    peak = math.log(max(probs))
    weights = [math.exp((math.log(p) - peak) / temperature) if p else 0.0 for p in probs]
    total = sum(weights)
    keep, mass = [], 0
    for index in sorted(range(len(weights)), key=lambda i: -weights[i]):
        if weights[index] == 0:
            break
        keep.append(index)
        mass += weights[index]
        if mass >= total * top_p:
            break
    return {i: weights[i] / mass for i in keep}


if __name__ == "__main__":
    p = [0.5, 0.3, 0.2]
    dist = distribution(p, 1, .75)
    assert set(dist) == {0, 1} and math.isclose(dist[0], .625)
    assert math.isclose(distribution(p, 0.5, 1)[0], 25/38)
    assert set(distribution(p, 1, .49)) == {0}
    assert distribution([0.0, 1.0, 0.0], 1, 1) == {1: 1.0}
    assert distribution([0.5, 0.5, 0.0], 1, 0.5) == {0: 1.0}
    for invalid in ([], [0.0, 0.0], [-0.2, 1.2], [float("nan"), 1.0]):
        try:
            distribution(invalid, 1, 1)
        except ValueError:
            continue
        raise AssertionError("invalid probability vector accepted")
    print("PASS top_p=.75 -> [.625,.375,0]; T=.5 -> first=25/38")
